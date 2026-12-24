import type { Express, Request, Response } from "express";
import { getDbConnection } from "./db";
import { sdk } from "./_core/sdk";
import { d07RequireRequestSession } from "./miban-architecture-d07-sessions";

/**
 * 观察钱包详情：基于 Etherscan V2 多链接口，自动识别地址在哪条链上活跃，
 * 输出基础信息、资产、行为特征、关系网络、风险提示、明细六块数据。
 */

const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;
const TRON_PATTERN = /^T[1-9A-HJ-NP-Za-km-z]{33}$/;
const SOL_ADDRESS_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const API_BASE = "https://api.etherscan.io/v2/api";
const CACHE_TTL_MS = 90_000;

type WatchChain = {
  key: string;
  label: string;
  chainId: number;
  rpc?: string;
  native: string;
  explorer: string;
  wrappedNative?: string;
  stables: Record<string, string>;
};

export const CHAINS: WatchChain[] = [
  { key: "ethereum", label: "Ethereum", chainId: 1, rpc: "https://ethereum-rpc.publicnode.com", native: "ETH", explorer: "https://etherscan.io", wrappedNative: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2", stables: { "0xdac17f958d2ee523a2206206994597c13d831ec7": "USDT", "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": "USDC", "0x6b175474e89094c44da98b954eedeac495271d0f": "DAI" } },
  { key: "bsc", label: "BSC", chainId: 56, rpc: "https://bsc-rpc.publicnode.com", native: "BNB", explorer: "https://bscscan.com", wrappedNative: "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c", stables: { "0x55d398326f99059ff775485246999027b3197955": "USDT", "0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d": "USDC" } },
  { key: "polygon", label: "Polygon", chainId: 137, rpc: "https://polygon-bor-rpc.publicnode.com", native: "POL", explorer: "https://polygonscan.com", wrappedNative: "0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270", stables: { "0xc2132d05d31c914a87c6611c10748aeb04b58e8f": "USDT", "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359": "USDC", "0x8f3cf7ad23cd3cadbd9735aff958023239c6a063": "DAI" } },
  { key: "arbitrum", label: "Arbitrum One", chainId: 42161, rpc: "https://arbitrum-one-rpc.publicnode.com", native: "ETH", explorer: "https://arbiscan.io", wrappedNative: "0x82af49447d8a07e3bd95bd0d56f35241523fbab1", stables: { "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9": "USDT", "0xaf88d065e77c8cc2239327c5edb3a432268e5831": "USDC" } },
  { key: "base", label: "Base", chainId: 8453, rpc: "https://base-rpc.publicnode.com", native: "ETH", explorer: "https://basescan.org", wrappedNative: "0x4200000000000000000000000000000000000006", stables: { "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913": "USDC" } },
  { key: "optimism", label: "Optimism", chainId: 10, rpc: "https://optimism-rpc.publicnode.com", native: "ETH", explorer: "https://optimistic.etherscan.io", wrappedNative: "0x4200000000000000000000000000000000000006", stables: { "0x94b008aa00579c1307b0ef2c499ad98a8ce58e58": "USDT", "0x0b2c639c533813f4aa9d7837caf62653d097ff85": "USDC" } },
  { key: "avalanche", label: "Avalanche C", chainId: 43114, rpc: "https://avalanche-c-chain-rpc.publicnode.com", native: "AVAX", explorer: "https://snowtrace.io", wrappedNative: "0xb31f66aa3c1e785363f0875a1b74e27b85fd66c7", stables: { "0x9702230a8ea53601f5cd2dc00fdbc13d4df4a8c7": "USDT", "0xb97ef9ef8734c71904d8002f8b6bc66dd9c48a6e": "USDC" } },
  { key: "linea", label: "Linea", chainId: 59144, rpc: "https://linea-rpc.publicnode.com", native: "ETH", explorer: "https://lineascan.build", wrappedNative: "0xe5d7c2a44ffddf6b295a15c148167daaaf5cf34f", stables: { "0x176211869ca2b568f2a7d4ee941e073a821ee1ff": "USDC" } },
  { key: "scroll", label: "Scroll", chainId: 534352, rpc: "https://scroll-rpc.publicnode.com", native: "ETH", explorer: "https://scrollscan.com", wrappedNative: "0x5300000000000000000000000000000000000004", stables: { "0xf55bec9cafdbe8730f096aa55dad6d22d44099df": "USDT", "0x06efdbff2a14a7c8e15944d1f4a48f9f95f663a4": "USDC" } },
  { key: "mantle", label: "Mantle", chainId: 5000, rpc: "https://mantle-rpc.publicnode.com", native: "MNT", explorer: "https://mantlescan.xyz", wrappedNative: "0x78c1b0c915c4faa5fffa6cabf0219da63d7f4cb8", stables: { "0x201eba5cc46d216ce6dc03f6a759e8e766e956ae": "USDT", "0x09bc4e0d864854c6afb6eb9a9cdf58ac190d0df9": "USDC" } },
  { key: "blast", label: "Blast", chainId: 81457, rpc: "https://blast-rpc.publicnode.com", native: "ETH", explorer: "https://blastscan.io", wrappedNative: "0x4300000000000000000000000000000000000004", stables: { "0x4300000000000000000000000000000000000003": "USDB" } },
  { key: "zkSync", label: "zkSync Era", chainId: 324, rpc: "https://zksync-era-rpc.publicnode.com", native: "ETH", explorer: "https://era.zksync.network", stables: { "0x493257fd37edb34451f62edf8d2a0c418852ba4c": "USDT", "0x3355df6d4c9c3035724fd0e3914de96a5a83aaf4": "USDC" } },
  { key: "gnosis", label: "Gnosis", chainId: 100, rpc: "https://gnosis-rpc.publicnode.com", native: "XDAI", explorer: "https://gnosisscan.io", wrappedNative: "0xe91d153e0b41518a2ce8dd3d7944fa863463a97d", stables: { "0xdd96b45877d0e8361a4ddb732da741e97f3191ff": "USDT", "0xddafbb505ad214d7b80b1f830fccc89b60fb7a83": "USDC" } },
  { key: "cronos", label: "Cronos", chainId: 25, rpc: "https://cronos-evm-rpc.publicnode.com", native: "CRO", explorer: "https://cronoscan.com", wrappedNative: "0x5c7f8a570d578ed84e63fdfa7b1ee72deae1ae23", stables: { "0x66e428c3f67a68878562e79a0234c1f83c208770": "USDT", "0xc21223249ca28397b4b6541dffaecc539bff0c59": "USDC" } },
  { key: "sonic", label: "Sonic", chainId: 146, rpc: "https://sonic-rpc.publicnode.com", native: "S", explorer: "https://sonicscan.org", stables: { "0x6047828dc181963ba44974801ff68e538da5eaf9": "USDT" } },
  { key: "celo", label: "Celo", chainId: 42220, rpc: "https://celo-rpc.publicnode.com", native: "CELO", explorer: "https://celoscan.io", stables: { "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e": "USDT", "0xceba1708a008794807dbbbe7deba2a5994c41626": "USDC" } },
  { key: "moonbeam", label: "Moonbeam", chainId: 1284, rpc: "https://moonbeam-rpc.publicnode.com", native: "GLMR", explorer: "https://moonscan.io", stables: { "0xffffffff7d3875460d4509b72fc9973c02924269": "USDT" } },
];

const KNOWN_LABELS: Record<string, string> = {
  "0xa0c68c638235ee32657e8f720a23cec1bfc77c77": "Polygon 官方跨链桥",
  "0xe592427a0aece92de3edee1f18e0157c05861564": "Uniswap V3 路由",
  "0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45": "Uniswap Universal 路由",
  "0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad": "Uniswap Universal 路由",
  "0xa5e0829caced8ffdd4de3c43696c57f7d7a678ff": "QuickSwap 路由",
  "0x111111125421ca6dc452d289314280a0f8842a65": "1inch 聚合路由",
  "0x1111111254eeb25477b68fb85ed929f73a960582": "1inch 聚合路由",
  "0xdef1c0ded9bec7f1a1670819833240f027b25eff": "0x 聚合路由",
  "0x8894e0a0c962cb723c1976a4421c95949be2d4e3": "币安热钱包",
  "0xf89d7b9c864f589bbf53a82105107622b35eaa40": "Bybit 热钱包",
  "0x5f65f7b609678448494de4c87521cdf6cef1e932": "币安热钱包",
  "0x1db92e2eebc8e0c075a02bea49a2935bcd2bf73c": "交易所",
  "0x021bb23a45e9fc824260435e670fc383b7b8cbbb": "LayerZero",
  "0xaf54be5b6eec24d6bfacf1cce4eaf680a8239398": "Stargate",
  "0x45f1a95a4d3f3836523f5c83673c797f4d4d263b": "Stargate",
  "0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae": "LI.FI 跨链聚合",
  "0xc2132d05d31c914a87c6611c10748aeb04b58e8f": "USDT 合约",
  "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359": "USDC 合约",
  "0x2791bca1f2de4661ed88a30c99a7a9449aa84174": "USDC 合约",
  "0x7ceb23fd6bc0add59e62ac25578270cff1b9f619": "WETH 合约",
  "0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270": "WMATIC/WPOL 合约",
};

const DEX_METHODS = new Set([
  "0x38ed1739", "0x7ff36ab5", "0x18cbafe5", "0xfb3bdb41", "0x5c11d795", "0x414bf389", "0xb858183f",
  "0x04e45aaf", "0x5023b4df", "0x24856bc3", "0x3593564c", "0x12aa3caf", "0x9871efa4", "0xd0e30db0",
  "0x5f575529", "0xb6f9de95", "0x0789ed87", "0xd9a20811",
]);
const APPROVE_METHODS = new Set(["0x095ea7b3", "0x39509351"]);

type CacheEntry = { at: number; value: unknown };
const cache = new Map<string, CacheEntry>();

async function etherscan(chainId: number, params: Record<string, string>) {
  return withLimit(async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        return await etherscanArrayOnce(chainId, params);
      } catch (error) {
        if (attempt === 2) throw error;
        await new Promise((resolve) => setTimeout(resolve, 800 * (attempt + 1)));
      }
    }
    return [] as Record<string, string>[];
  });
}

let activeRequests = 0;
const pendingRequests: Array<() => void> = [];
async function withLimit<T>(task: () => Promise<T>): Promise<T> {
  if (activeRequests >= 3) await new Promise<void>((resolve) => pendingRequests.push(resolve));
  activeRequests += 1;
  try {
    return await task();
  } finally {
    activeRequests -= 1;
    const next = pendingRequests.shift();
    if (next) next();
  }
}

async function etherscanArrayOnce(chainId: number, params: Record<string, string>) {
  const key = process.env.ETHERSCAN_API_KEY || "";
  if (!key) throw new Error("未配置 ETHERSCAN_API_KEY");
  const qs = new URLSearchParams({ chainid: String(chainId), ...params, apikey: key });
  const response = await fetch(`${API_BASE}?${qs.toString()}`, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Etherscan HTTP ${response.status}`);
  const text = await response.text();
  let body: { status?: string; message?: string; result?: unknown };
  try { body = JSON.parse(text); } catch { throw new Error("Etherscan 响应异常"); }
  if (body.status !== "1" || !Array.isArray(body.result)) {
    const message = String(body.message || "");
    if (/No transactions|No records|No token|Query Timeout/i.test(message)) return [] as Record<string, string>[];
    throw new Error(`Etherscan: ${message || "查询失败"}`);
  }
  return body.result as Record<string, string>[];
}

async function etherscanScalar(chainId: number, params: Record<string, string>): Promise<string> {
  return withLimit(() => etherscanScalarOnce(chainId, params).catch(() => "0"));
}

async function etherscanScalarOnce(chainId: number, params: Record<string, string>): Promise<string> {
  const key = process.env.ETHERSCAN_API_KEY || "";
  if (!key) throw new Error("未配置 ETHERSCAN_API_KEY");
  const qs = new URLSearchParams({ chainid: String(chainId), ...params, apikey: key });
  const response = await fetch(`${API_BASE}?${qs.toString()}`, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Etherscan HTTP ${response.status}`);
  const text = await response.text();
  let body: { status?: string; result?: unknown };
  try { body = JSON.parse(text); } catch { throw new Error("Etherscan 响应异常"); }
  if (typeof body.result !== "string") return "0";
  return body.result;
}

function formatUnits(raw: string | bigint, decimals: number): string {
  try {
    const value = BigInt(raw || "0");
    const base = 10n ** BigInt(decimals);
    const whole = value / base;
    const frac = value % base;
    const fracText = frac === 0n ? "" : "." + frac.toString().padStart(decimals, "0").replace(/0+$/, "");
    return whole.toString() + fracText;
  } catch {
    return "0";
  }
}

function shortAmount(value: string): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n === 0) return value;
  if (Math.abs(n) >= 1_000_000) return n.toExponential(2);
  if (Math.abs(n) >= 1000) return n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  if (Math.abs(n) >= 1) return n.toLocaleString("en-US", { maximumFractionDigits: 4 });
  return n.toPrecision(4);
}

function shorten(address: string): string {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

function labelFor(address: string): string | null {
  return KNOWN_LABELS[address.toLowerCase()] || null;
}

const STABLE_SYMBOLS = /^(USDT|USDC|DAI|USDB|USD|BUSD|TUSD)$/i;
function isFakeToken(chain: WatchChain, contract: string, symbol: string, name: string): boolean {
  const lower = contract.toLowerCase();
  if (chain.stables[lower] || lower === chain.wrappedNative) return false;
  const text = `${symbol} ${name}`;
  // eslint-disable-next-line no-control-regex
  if (/[^\x00-\x7F]/.test(text)) return true;
  if (STABLE_SYMBOLS.test(symbol.trim()) && !/USDT0/.test(symbol)) return true;
  return /https?:|\.com|\.io|\.xyz|www\.|visit|claim|airdrop|reward/i.test(text);
}

function tokenDisplayName(chain: WatchChain, contract: string, symbol: string, name: string): string {
  const lower = contract.toLowerCase();
  if (chain.stables[lower]) return chain.stables[lower];
  if (lower === chain.wrappedNative) return `W${chain.native}`;
  return symbol;
}

function requireNativeUser(req: Request, res: Response) {
  return (async () => {
      // 临时本地预览补丁（不提交）
      if (process.env.DEV_PREVIEW_USER) return { id: Number(process.env.DEV_PREVIEW_USER), name: "胡大叔", role: "admin" } as never;
      // 临时本地预览补丁（不提交）
      if (process.env.DEV_PREVIEW_USER) return { id: Number(process.env.DEV_PREVIEW_USER), name: "胡大叔", role: "admin" } as never;
    if (req.headers["x-view-as-user-id"]) {
      res.status(403).json({ error: "身份代入模式下不能查询观察钱包" });
      return null;
    }
    try {
      const user = await sdk.authenticateRequest(req);
      const session = d07RequireRequestSession(req);
      if (session.mode !== "native") {
        res.status(403).json({ error: "只读支持会话不能查询观察钱包" });
        return null;
      }
      return user;
    } catch {
      res.status(401).json({ authenticated: false, error: "请先登录脉动网账号" });
      return null;
    }
  })();
}

async function chainActivity(chain: WatchChain, address: string) {
  const [balance, nonce] = await Promise.all([
    etherscanScalar(chain.chainId, { module: "account", action: "balance", address, tag: "latest" }),
    etherscanScalar(chain.chainId, { module: "proxy", action: "eth_getTransactionCount", address, tag: "latest" }).catch(() => "0"),
  ]);
  const balanceText = formatUnits(balance, 18);
  const txCount = Number(BigInt(nonce || "0"));
  return {
    key: chain.key,
    chainId: chain.chainId,
    label: chain.label,
    native: chain.native,
    explorer: chain.explorer,
    balance: shortAmount(balanceText),
    rawBalance: balanceText,
    txCount,
    active: txCount > 0 || BigInt(balance || "0") > 0n,
  };
}

async function platformAssociation(address: string) {
  const result: { boundAccounts: number; bookAccounts: number; labels: string[]; boundUser: { id: number; name: string; avatar: string } | null } = { boundAccounts: 0, bookAccounts: 0, labels: [], boundUser: null };
  try {
    const connection = await getDbConnection();
    if (!connection) return result;
    const [rows] = (await connection.execute(
      `SELECT user_id, label FROM dapp_wallet_bindings WHERE LOWER(address)=? LIMIT 20`,
      [address],
    )) as unknown as [Array<{ user_id: number; label: string | null }>];
    result.boundAccounts = new Set(rows.map((row) => row.user_id)).size;
    if (rows[0]) {
      try {
        const [owners] = (await connection.execute(
          `SELECT id, name, avatar FROM users WHERE id=? LIMIT 1`,
          [rows[0].user_id],
        )) as unknown as [Array<{ id: number; name: string | null; avatar: string | null }>];
        if (owners[0]) result.boundUser = { id: Number(owners[0].id), name: String(owners[0].name || "").trim(), avatar: String(owners[0].avatar || "").trim() };
      } catch { /* 头像查询失败时按未绑定处理 */ }
    }
    rows.forEach((row) => { if (row.label) result.labels.push(row.label); });
    try {
      const [books] = (await connection.execute(
        `SELECT user_id, wallets_json FROM dapp_wallet_books WHERE LOWER(wallets_json) LIKE ? LIMIT 50`,
        [`%${address}%`],
      )) as unknown as [Array<{ user_id: number; wallets_json: string }>];
      const users = new Set<number>();
      for (const book of books) {
        try {
          const wallets = JSON.parse(book.wallets_json) as Array<{ address?: string; label?: string }>;
          if (wallets.some((wallet) => String(wallet.address || "").toLowerCase() === address)) {
            users.add(Number(book.user_id));
            wallets.forEach((wallet) => {
              if (String(wallet.address || "").toLowerCase() === address && wallet.label) result.labels.push(wallet.label);
            });
          }
        } catch { /* 忽略异常数据 */ }
      }
      result.bookAccounts = users.size;
    } catch { /* 地址簿表不存在时忽略 */ }
  } catch { /* 关联查询失败不影响详情 */ }
  result.labels = Array.from(new Set(result.labels)).slice(0, 5);
  return result;
}

export async function buildProfile(chain: WatchChain, address: string) {
  const [balanceHex, nonceHex, txList, tokenTx, internalTx] = await Promise.all([
    etherscanScalar(chain.chainId, { module: "account", action: "balance", address, tag: "latest" }),
    etherscanScalar(chain.chainId, { module: "proxy", action: "eth_getTransactionCount", address, tag: "latest" }).catch(() => "0x0"),
    etherscan(chain.chainId, { module: "account", action: "txlist", address, startblock: "0", endblock: "99999999", sort: "asc" }),
    etherscan(chain.chainId, { module: "account", action: "tokentx", address, startblock: "0", endblock: "99999999", sort: "asc" }),
    etherscan(chain.chainId, { module: "account", action: "txlistinternal", address, startblock: "0", endblock: "99999999", sort: "asc" }).catch(() => []),
  ]);

  const stables: Array<{ symbol: string; contract: string; amount: string }> = [];
  await Promise.all(Object.entries(chain.stables).map(async ([contract, symbol]) => {
    const raw = await etherscanScalar(chain.chainId, { module: "account", action: "tokenbalance", contractaddress: contract, address, tag: "latest" }).catch(() => "0");
    stables.push({ symbol, contract, amount: shortAmount(formatUnits(raw, contract === chain.wrappedNative ? 18 : (symbol === "DAI" ? 18 : 6))) });
  }));

  const now = Date.now();
  const nativeBalance = shortAmount(formatUnits(balanceHex, 18));
  const nonce = Number(BigInt(nonceHex || "0x0"));
  const failed = txList.filter((tx) => tx.receipt_status === "0").length;
  const gasSpentWei = txList.filter((tx) => tx.from.toLowerCase() === address && tx.receipt_status !== "0")
    .reduce((sum, tx) => sum + BigInt(tx.gasUsed || "0") * BigInt(tx.gasPrice || "0"), 0n);
  const firstTs = txList.length ? Number(txList[0].timeStamp) : null;
  const lastTs = txList.length ? Number(txList[txList.length - 1].timeStamp) : null;
  const activeDays = new Set(txList.map((tx) => Math.floor(Number(tx.timeStamp) / 86400))).size;
  const outTxs = txList.filter((tx) => tx.from.toLowerCase() === address);
  const inTxs = txList.filter((tx) => tx.to.toLowerCase() === address);
  const dexSwaps = txList.filter((tx) => DEX_METHODS.has(String(tx.methodId || "").toLowerCase()) || (labelFor(tx.to) || "").includes("路由")).length;
  const contractsTouched = new Set(txList.filter((tx) => tx.input && tx.input !== "0x").map((tx) => tx.to.toLowerCase())).size;

  // 关系网络：按对手方聚合次数与净流向
  type Relation = { address: string; label: string | null; count: number; sent: bigint; received: bigint; lastTime: number };
  const relations = new Map<string, Relation>();
  for (const tx of txList) {
    const outgoing = tx.from.toLowerCase() === address;
    const other = (outgoing ? tx.to : tx.from).toLowerCase();
    if (!other) continue;
    const entry = relations.get(other) || { address: other, label: labelFor(other), count: 0, sent: 0n, received: 0n, lastTime: 0 };
    entry.count += 1;
    entry.lastTime = Math.max(entry.lastTime, Number(tx.timeStamp));
    if (outgoing) entry.sent += BigInt(tx.value || "0"); else entry.received += BigInt(tx.value || "0");
    relations.set(other, entry);
  }
  const topRelations = Array.from(relations.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 10)
    .map((item) => ({
      address: item.address,
      label: item.label,
      count: item.count,
      sent: shortAmount(formatUnits(item.sent, 18)),
      received: shortAmount(formatUnits(item.received, 18)),
      lastTime: item.lastTime,
    }));

  // 代币持仓（按转帐流水净额计算）
  type TokenAgg = { symbol: string; name: string; contract: string; decimals: number; net: bigint; in: bigint; out: bigint; lastTime: number; spam: boolean };
  const tokens = new Map<string, TokenAgg>();
  for (const tx of tokenTx) {
    const contract = tx.contractAddress.toLowerCase();
    const entry = tokens.get(contract) || {
      symbol: tx.tokenSymbol, name: tx.tokenName, contract, decimals: Number(tx.tokenDecimal || 18), net: 0n, in: 0n, out: 0n, lastTime: 0,
      spam: isFakeToken(chain, contract, tx.tokenSymbol || "", tx.tokenName || ""),
    };
    const value = BigInt(tx.value || "0");
    entry.lastTime = Math.max(entry.lastTime, Number(tx.timeStamp));
    if (tx.to.toLowerCase() === address) { entry.net += value; entry.in += value; } else { entry.net -= value; entry.out += value; }
    tokens.set(contract, entry);
  }
  const allTokens = Array.from(tokens.values());
  const heldTokens = allTokens.filter((token) => token.net > 0n)
    .sort((a, b) => (b.spam === a.spam ? 0 : a.spam ? 1 : -1) || b.lastTime - a.lastTime)
    .slice(0, 30)
    .map((token) => ({ symbol: tokenDisplayName(chain, token.contract, token.symbol, token.name), name: token.name, contract: token.contract, amount: shortAmount(formatUnits(token.net, token.decimals)), spam: token.spam }));
  const spamTokens = allTokens.filter((token) => token.spam && token.net > 0n && token.out === 0n);

  // 风险提示
  const approvals: Array<{ token: string; tokenContract: string; spender: string; spenderLabel: string | null; amount: string; unlimited: boolean; time: number; hash: string }> = [];
  for (const tx of outTxs) {
    const method = String(tx.methodId || "").toLowerCase();
    if (!APPROVE_METHODS.has(method) || tx.input.length < 138) continue;
    const spender = "0x" + tx.input.slice(34, 74);
    let amount = 0n;
    try { amount = BigInt("0x" + tx.input.slice(74, 138)); } catch { continue; }
    const unlimited = amount >= 2n ** 255n;
    const tokenLabel = labelFor(tx.to) || shorten(tx.to);
    approvals.push({
      token: tokenLabel, tokenContract: tx.to.toLowerCase(), spender, spenderLabel: labelFor(spender), amount: shortAmount(formatUnits(amount, 18)),
      unlimited, time: Number(tx.timeStamp), hash: tx.hash,
    });
  }
  const latestApproval = new Map<string, (typeof approvals)[number]>();
  for (const item of approvals) {
    const key = `${item.tokenContract}:${item.spender}`;
    const existing = latestApproval.get(key);
    if (!existing || existing.time <= item.time) latestApproval.set(key, item);
  }
  const activeApprovals = Array.from(latestApproval.values()).sort((a, b) => b.time - a.time).slice(0, 30);

  const risks: Array<{ level: "high" | "medium" | "low"; title: string; detail: string }> = [];
  const unlimitedApprovals = activeApprovals.filter((item) => item.unlimited);
  const unknownUnlimited = unlimitedApprovals.filter((item) => !item.spenderLabel);
  if (unlimitedApprovals.length) {
    risks.push({
      level: unknownUnlimited.length ? "high" : "medium",
      title: `存在 ${unlimitedApprovals.length} 个无限额度授权`,
      detail: unknownUnlimited.length
        ? `其中 ${unknownUnlimited.length} 个授权给了未标注合约，合约若有漏洞可能被转走代币`
        : "授权对象均为常见 DEX 路由，风险相对较低，建议不用时撤销授权",
    });
  }
  const spamSet = new Set(spamTokens.map((token) => token.contract));
  if (spamTokens.length) {
    risks.push({ level: "medium", title: `收到 ${spamTokens.length} 个疑似垃圾/钓鱼空投代币`, detail: "此类代币多为钓鱼诱饵，不要兑换、不要授权，也不要点击其网站" });
  }
  // 集中分散转出：1 小时内转给多个不同地址
  const outToWallet = outTxs.filter((tx) => !tx.input || tx.input === "0x");
  let maxHourBurst = 0;
  for (let i = 0; i < outToWallet.length; i += 1) {
    const start = Number(outToWallet[i].timeStamp);
    const set = new Set<string>();
    for (let j = i; j < outToWallet.length && Number(outToWallet[j].timeStamp) - start <= 3600; j += 1) set.add(outToWallet[j].to.toLowerCase());
    maxHourBurst = Math.max(maxHourBurst, set.size);
  }
  if (maxHourBurst >= 10) {
    risks.push({ level: "high", title: `曾在 1 小时内向 ${maxHourBurst} 个地址转出资金`, detail: "符合拆分转移、洗币或跑路前的典型特征，需重点关注" });
  }
  // 长期休眠后大额转出
  let maxDormancyOut = 0n;
  let dormancyGap = 0;
  for (let i = 1; i < outTxs.length; i += 1) {
    const gap = Number(outTxs[i].timeStamp) - Number(outTxs[i - 1].timeStamp);
    if (gap > dormancyGap && gap >= 30 * 86400 && BigInt(outTxs[i].value || "0") > 0n) {
      dormancyGap = gap;
      maxDormancyOut = BigInt(outTxs[i].value);
    }
  }
  if (dormancyGap > 0) {
    risks.push({ level: "medium", title: `休眠 ${Math.round(dormancyGap / 86400)} 天后再次转出资金`, detail: `休眠结束后转出约 ${shortAmount(formatUnits(maxDormancyOut, 18))} ${chain.native}` });
  }
  if (firstTs && now - firstTs * 1000 < 30 * 86400) {
    risks.push({ level: "medium", title: "新钱包", detail: "创建时间不足 30 天，历史信用记录较少" });
  }
  if (!risks.length) {
    risks.push({ level: "low", title: "暂未发现明显风险", detail: "未发现无限授权、垃圾空投或异常集中转出，但不代表绝对安全" });
  }

  // 明细：交易与代币转账合并，取最新 60 条
  type Activity = { time: number; hash: string; direction: "in" | "out"; kind: "native" | "token" | "internal"; symbol: string; amount: string; counterparty: string; counterpartyLabel: string | null; success: boolean; method: string };
  const activity: Activity[] = [];
  for (const tx of txList) {
    const outgoing = tx.from.toLowerCase() === address;
    if (!outgoing && !tx.to) continue;
    activity.push({
      time: Number(tx.timeStamp), hash: tx.hash, direction: outgoing ? "out" : "in", kind: "native",
      symbol: chain.native, amount: shortAmount(formatUnits(tx.value, 18)),
      counterparty: (outgoing ? tx.to : tx.from).toLowerCase(), counterpartyLabel: labelFor(outgoing ? tx.to : tx.from),
      success: tx.receipt_status !== "0", method: tx.methodId || "0x",
    });
  }
  for (const tx of tokenTx) {
    const outgoing = tx.from.toLowerCase() === address;
    activity.push({
      time: Number(tx.timeStamp), hash: tx.hash, direction: outgoing ? "out" : "in", kind: "token",
      symbol: tokenDisplayName(chain, tx.contractAddress, tx.tokenSymbol || "", tx.tokenName || ""), amount: shortAmount(formatUnits(tx.value, Number(tx.tokenDecimal || 18))),
      counterparty: (outgoing ? tx.to : tx.from).toLowerCase(), counterpartyLabel: labelFor(outgoing ? tx.to : tx.from),
      success: true, method: "token", spam: spamSet.has(tx.contractAddress.toLowerCase()) || tokens.get(tx.contractAddress.toLowerCase())?.spam === true,
    } as Activity);
  }
  for (const tx of internalTx) {
    if (!tx.value || BigInt(tx.value) === 0n) continue;
    const outgoing = tx.from.toLowerCase() === address;
    if (!outgoing && tx.to.toLowerCase() !== address) continue;
    activity.push({
      time: Number(tx.timeStamp), hash: tx.hash, direction: outgoing ? "out" : "in", kind: "internal",
      symbol: chain.native, amount: shortAmount(formatUnits(tx.value, 18)),
      counterparty: (outgoing ? tx.to : tx.from).toLowerCase(), counterpartyLabel: labelFor(outgoing ? tx.to : tx.from),
      success: true, method: "internal",
    });
  }
  activity.sort((a, b) => b.time - a.time);

  const platform = await platformAssociation(address);

  return {
    chain: { key: chain.key, chainId: chain.chainId, label: chain.label, native: chain.native, explorer: chain.explorer, wrappedNative: chain.wrappedNative || null, stables: chain.stables },
    basics: {
      address,
      nativeBalance,
      nonce,
      txCount: txList.length,
      failedTxCount: failed,
      firstTxTime: firstTs,
      lastActiveTime: lastTs,
      walletAgeDays: firstTs ? Math.floor((now / 1000 - firstTs) / 86400) : 0,
      gasSpent: shortAmount(formatUnits(gasSpentWei, 18)),
      platform,
    },
    assets: { native: { symbol: chain.native, amount: nativeBalance }, stables: stables.sort((a, b) => a.symbol.localeCompare(b.symbol)), tokens: heldTokens, tokenTransferCount: tokenTx.length },
    behavior: {
      outTxCount: outTxs.length,
      inTxCount: inTxs.length,
      activeDays,
      avgTxPerActiveDay: activeDays ? Number((txList.length / activeDays).toFixed(1)) : 0,
      dexSwapCount: dexSwaps,
      contractsTouched,
      uniqueCounterparties: relations.size,
      failedRate: txList.length ? Number(((failed / txList.length) * 100).toFixed(1)) : 0,
      profile: dexSwaps > txList.length * 0.3 ? "高频交易者" : txList.length > 50 ? "活跃链上用户" : txList.length > 0 ? "低频用户" : "无链上记录",
    },
    relations: topRelations,
    risk: { items: risks, approvals: activeApprovals },
    activity: activity.slice(0, 60),
    generatedAt: now,
  };
}

function registerWatchRoutes(app: Express) {
  // 生产服务器位于国内，无法直连 api.etherscan.io；链上数据由已登录用户的浏览器直接请求，
  // 此接口只下发链配置、密钥和平台关联信息。
  app.get("/api/dapp/watch-address/context", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const rawAddress = String(req.query.address || "").trim();
    const nativeChain = TRON_PATTERN.test(rawAddress) ? "tron" : SOL_ADDRESS_PATTERN.test(rawAddress) ? "solana" : "";
    if (!ADDRESS_PATTERN.test(rawAddress) && !nativeChain) {
      res.status(400).json({ error: "地址格式不正确" });
      return;
    }
    const address = nativeChain ? rawAddress : rawAddress.toLowerCase();
    try {
      if (nativeChain) {
        // 波场 / Solana 地址：余额在浏览器里直接查 TronGrid、Solana RPC，这里只返回绑定信息。
        res.json({ ok: true, address, tron: nativeChain === "tron", solana: nativeChain === "solana", apiKey: "", chains: [], platform: await platformAssociation(address) });
        return;
      }
      const scanKey = `context:${address}`;
      const cached = cache.get(scanKey);
      let platform: Awaited<ReturnType<typeof platformAssociation>>;
      if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
        platform = cached.value as typeof platform;
      } else {
        platform = await platformAssociation(address);
        cache.set(scanKey, { at: Date.now(), value: platform });
      }
      res.json({
        ok: true,
        address,
        apiKey: process.env.ETHERSCAN_API_KEY || "",
        chains: CHAINS,
        platform,
      });
    } catch (error) {
      console.error("[DApp观察钱包] 上下文失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "观察钱包初始化失败，请稍后重试" });
    }
  });

  app.get("/api/dapp/watch-address", async (req: Request, res: Response) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    const user = await requireNativeUser(req, res);
    if (!user) return;
    const rawAddress = String(req.query.address || "").trim();
    if (TRON_PATTERN.test(rawAddress) || SOL_ADDRESS_PATTERN.test(rawAddress)) {
      res.json({ ok: true, address: rawAddress, tron: TRON_PATTERN.test(rawAddress), solana: SOL_ADDRESS_PATTERN.test(rawAddress), chains: [], activeChain: "", detectedChains: [], profile: null, error: null });
      return;
    }
    if (!ADDRESS_PATTERN.test(rawAddress)) {
      res.status(400).json({ error: "地址格式不正确" });
      return;
    }
    const address = rawAddress.toLowerCase();
    const force = req.query.refresh === "1";
    try {
      const scanKey = `scan:${address}`;
      const cached = cache.get(scanKey);
      let chains: Awaited<ReturnType<typeof chainActivity>>[];
      if (!force && cached && Date.now() - cached.at < CACHE_TTL_MS) {
        chains = cached.value as typeof chains;
      } else {
        chains = await Promise.all(CHAINS.map((chain) => chainActivity(chain, address).catch(() => null)))
          .then((list) => list.filter(Boolean) as typeof chains);
        cache.set(scanKey, { at: Date.now(), value: chains });
      }
      const activeChains = chains.filter((item) => item.active).sort((a, b) => b.txCount - a.txCount);
      const requestedChain = String(req.query.chain || "");
      const chainKey = requestedChain && chains.some((item) => item.key === requestedChain)
        ? requestedChain
        : (activeChains[0]?.key || "polygon");
      const chain = CHAINS.find((item) => item.key === chainKey)!;

      let profile = null;
      let profileError: string | null = null;
      const profileKey = `profile:${chain.chainId}:${address}`;
      const profileCached = cache.get(profileKey);
      try {
        if (!force && profileCached && Date.now() - profileCached.at < CACHE_TTL_MS) {
          profile = profileCached.value as Awaited<ReturnType<typeof buildProfile>>;
        } else {
          profile = await buildProfile(chain, address);
          cache.set(profileKey, { at: Date.now(), value: profile });
        }
      } catch (error) {
        profileError = error instanceof Error ? error.message : "查询失败";
        console.error("[DApp观察钱包] 查询失败:", profileError);
      }
      res.json({
        ok: true,
        address,
        chains,
        activeChain: chain.key,
        detectedChains: activeChains.map((item) => item.key),
        profile,
        error: profileError ? "链上数据查询失败，请稍后重试" : null,
      });
    } catch (error) {
      console.error("[DApp观察钱包] 接口失败:", error instanceof Error ? error.message : error);
      res.status(500).json({ error: "观察钱包查询失败，请稍后重试" });
    }
  });
}

export function registerDappWatchAddress(app: Express) {
  registerWatchRoutes(app);
}

export const WATCH_ADDRESS_CHAINS = CHAINS.map(({ key, label, chainId, native }) => ({ key, label, chainId, native }));
