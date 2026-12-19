export const FUNDER_ONCHAIN_PROOF_LEDGER_ID = 52;
export const FUNDER_ONCHAIN_PROOF_CHAIN_ID = 1;
export const FUNDER_ONCHAIN_PROOF_PRIMARY_SEGMENT = '__primary__';

export const FUNDER_ONCHAIN_PROOF_TOKENS = [
  { symbol: 'ETH', name: 'Ethereum', decimals: 18, contract: null },
  { symbol: 'USDT', name: 'Tether USD', decimals: 6, contract: '0xdac17f958d2ee523a2206206994597c13d831ec7' },
  { symbol: 'USDC', name: 'USD Coin', decimals: 6, contract: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48' },
  { symbol: 'WBTC', name: 'Wrapped Bitcoin', decimals: 8, contract: '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599' },
  { symbol: 'LINK', name: 'Chainlink', decimals: 18, contract: '0x514910771af9ca656af840dff83e8264ecf986ca' },
  // 稳定币与主流/DeFi/黄金代币；每个合约的 symbol() 与 decimals() 已用链上 RPC 核对。
  { symbol: 'DAI', name: 'Dai', decimals: 18, contract: '0x6b175474e89094c44da98b954eedeac495271d0f' },
  { symbol: 'USDe', name: 'Ethena USDe', decimals: 18, contract: '0x4c9edd5852cd905f086c759e8383e09bff1e68b3' },
  { symbol: 'PYUSD', name: 'PayPal USD', decimals: 6, contract: '0x6c3ea9036406852006290770bedfcaba0e23a0e8' },
  { symbol: 'UNI', name: 'Uniswap', decimals: 18, contract: '0x1f9840a85d5af5bf1d1762f925bdaddc4201f984' },
  { symbol: 'AAVE', name: 'Aave', decimals: 18, contract: '0x7fc66500c84a76ad7e9c93437bfc5ac33e2ddae9' },
  { symbol: 'LDO', name: 'Lido DAO', decimals: 18, contract: '0x5a98fcbea516cf06857215779fd812ca3bef1b32' },
  { symbol: 'CRV', name: 'Curve DAO', decimals: 18, contract: '0xd533a949740bb3306d119cc777fa900ba034cd52' },
  { symbol: 'MKR', name: 'Maker', decimals: 18, contract: '0x9f8f72aa9304c8b593d555f12ef6589cc3a579a2' },
  { symbol: 'PAXG', name: 'PAX Gold', decimals: 18, contract: '0x45804880de22913dafe09f4980848ece6ecbaf78' },
  { symbol: 'XAUt', name: 'Tether Gold', decimals: 6, contract: '0x68749665ff8d2d112fa859aa293f07a622782f38' },
] as const;

export const FUNDER_ONCHAIN_PROOF_BSC_CHAIN_ID = 56;
export const FUNDER_ONCHAIN_PROOF_BSC_ETH = {
  symbol: 'ETH', name: 'Binance-Peg Ethereum Token', decimals: 18,
  contract: '0x2170ed0880ac9a755fd29b2688956bd959f933f8',
} as const;
/** BSC 固定读取：原生 BNB 与 BEP-20 代币，合约小数位已用链上 decimals() 核对。 */
export const FUNDER_ONCHAIN_PROOF_BSC_TOKENS = [
  { symbol: 'BNB', name: 'BNB', decimals: 18, contract: null },
  FUNDER_ONCHAIN_PROOF_BSC_ETH,
  { symbol: 'USDT', name: 'Binance-Peg Tether USD', decimals: 18, contract: '0x55d398326f99059ff775485246999027b3197955' },
  { symbol: 'USDC', name: 'Binance-Peg USD Coin', decimals: 18, contract: '0x8ac76a51cc950d9822d68b83fe1ad97b32cd580d' },
  { symbol: 'WBTC', name: 'Binance-Peg Wrapped BTC', decimals: 8, contract: '0x0555e30da8f98308edb960aa94c0db47230d2b9c' },
  // BSquared Token（B2），仅 BSC；合约、小数位、余额已用链上 decimals()/balanceOf 核对。
  { symbol: 'B2', name: 'BSquared Token', decimals: 18, contract: '0x783c3f003f172c6ac5ac700218a357d2d66ee2a2' },
  { symbol: 'FDUSD', name: 'First Digital USD', decimals: 18, contract: '0xc5f0f7b66764f6ec8c8dff7ba683102295e16409' },
  { symbol: 'BUSD', name: 'Binance USD', decimals: 18, contract: '0xe9e7cea3dedca5984780bafc599bd69add087d56' },
  { symbol: 'USDe', name: 'Ethena USDe (BSC)', decimals: 18, contract: '0x5d3a1ff2b6bab83b63cd9ad0787074081a52ef34' },
  { symbol: 'SOL', name: 'Binance-Peg SOL', decimals: 18, contract: '0x570a5d26f7765ecb712c0924e4de545b89fd43df' },
  { symbol: 'XRP', name: 'Binance-Peg XRP', decimals: 18, contract: '0x1d2f0da169ceb9fc7b3144628db156f3f6c60dbe' },
  { symbol: 'DOGE', name: 'Binance-Peg Dogecoin', decimals: 8, contract: '0xba2ae424d960c26247dd6c32edc70b295c744c43' },
  { symbol: 'ADA', name: 'Binance-Peg ADA', decimals: 18, contract: '0x3ee2200efb3400fabb9aacf31297cbdd1d435d47' },
] as const;
export const FUNDER_ONCHAIN_PROOF_BSC_SYMBOLS = FUNDER_ONCHAIN_PROOF_BSC_TOKENS.map((token) => token.symbol);

/** 同一个公开地址自动读取两链；管理员无需选择网络。 */
export const FUNDER_ONCHAIN_PROOF_NETWORKS = [
  {
    chainId: 1, label: '以太坊主网', shortLabel: 'Ethereum',
    rpcUrls: ['https://ethereum-rpc.publicnode.com', 'https://eth.llamarpc.com'],
    explorerUrl: 'https://etherscan.io', explorerLabel: 'Etherscan',
    tokens: FUNDER_ONCHAIN_PROOF_TOKENS,
  },
  {
    chainId: 56, label: 'BSC 智能链', shortLabel: 'BSC',
    rpcUrls: ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.binance.org'],
    explorerUrl: 'https://bscscan.com', explorerLabel: 'BscScan',
    tokens: FUNDER_ONCHAIN_PROOF_BSC_TOKENS,
  },
] as const;
export type FunderOnchainProofChainId = 1 | 56;

export const FUNDER_ONCHAIN_PROOF_SYMBOLS = ['ETH', 'BNB', 'B2', 'USDT', 'USDC', 'WBTC', 'LINK', 'DAI', 'USDe', 'PYUSD', 'UNI', 'AAVE', 'LDO', 'CRV', 'MKR', 'PAXG', 'XAUt', 'FDUSD', 'BUSD', 'SOL', 'XRP', 'DOGE', 'ADA'] as const;
export type FunderOnchainProofSymbol = (typeof FUNDER_ONCHAIN_PROOF_SYMBOLS)[number];
export type FunderOnchainProofTokenBalance = {
  symbol: FunderOnchainProofSymbol;
  decimals: number;
  /** 未成功查询时为空，绝不把失败或未查询显示为 0。 */
  balance: string | null;
};
export type FunderOnchainProofResult = {
  chainId: FunderOnchainProofChainId;
  address: string;
  tokens: FunderOnchainProofTokenBalance[];
  updatedAt: string | null;
  error: string | null;
};
export const FUNDER_ONCHAIN_PROOF_MAX_ADDRESSES = 10;
/** Aster（币安钱包永续的底层交易所）公开链上查询：只需地址，不需要密钥。 */
export const ASTER_PERP_PUBLIC_RPC_URL = 'https://tapi.asterdex.com/info';
/** Aster 官方地址查询页：余额、持仓与链上交易记录，任何人可用地址打开核对。 */
export const ASTER_PERP_EXPLORER_URL = 'https://www.asterdex.com/en/explorer/address';
/** Aster 官方查询页背后的公开接口：持仓额外带开仓成本价与杠杆（无密钥）。 */
export const ASTER_PERP_EXPLORER_API_URL = 'https://explorer.asterdex.com/explorer';
/** Aster 永续公开行情接口（fapi）：读取实时标记价 markPrice，无需密钥。 */
export const ASTER_PERP_FAPI_URL = 'https://fapi.asterdex.com';
export type FunderAsterPerpAsset = { asset: string; walletBalance: number };
export type FunderAsterPerpPosition = {
  tradingProduct: 'perps' | 'shieldmode' | string;
  symbol: string;
  positionSide: 'BOTH' | 'LONG' | 'SHORT' | string;
  /** perps：持仓数量；shieldmode：qty。 */
  positionAmount: string | null;
  /** perps：名义价值（USDT）；shieldmode 不返回。 */
  notionalValue: string | null;
  /** perps：未实现盈亏（USDT）；shieldmode：pnl2usdt。 */
  unrealizedProfit: string | null;
  /** perps：累计已实现盈亏；shieldmode：pnlPercentage。 */
  cumRealized: string | null;
  leverage: number | null;
  margin: string | null;
  marginAsset: string | null;
  entryPrice: string | null;
  liqPrice: string | null;
  /** 逐仓 ISOLATED / 全仓 CROSSED：来自 Aster 区块浏览器的 AdjustMarginType 记录，未知为 null。 */
  marginType?: 'ISOLATED' | 'CROSSED' | null;
  cumFundingFee: string | null;
  createTime: number | null;
  openChainHash: string | null;
};
export type FunderAsterPerpResult = {
  address: string;
  /** enabled 时 Aster 只返回地址和该状态，不返回任何余额与持仓。 */
  accountPrivacy: 'enabled' | 'disabled' | string;
  perpAssets: FunderAsterPerpAsset[];
  positions: FunderAsterPerpPosition[];
  updatedAt: string | null;
  /** 接口不可用或返回异常时的原因；失败绝不显示为 0。 */
  error: string | null;
};

/**
 * 强平价估算：Aster 公开接口不返回强平价（positionRisk 需要签名），
 * 只能按全仓 USDT 保证金规则从钱包余额与开仓成本价反推：
 * P = (Σ多仓数量×成本价 − Σ空仓数量×成本价 − 钱包余额) / (净仓位 − 维持保证金率 × 总仓位)
 * 维持保证金率取 0.25%，与测试地址单方向持仓时币安钱包显示的强平价一致；
 * 风险限额分档与大仓位可能不同，展示时必须注明“估算”。
 */
export const ASTER_PERP_ESTIMATED_MAINTENANCE_MARGIN_RATE = 0.0025;
/** 净敞口占总仓位低于该比例视为多空对冲，此时强平价由余额微小波动决定，没有参考意义。 */
export const ASTER_PERP_HEDGED_EXPOSURE_RATIO = 0.3;
export type FunderAsterLiquidationEstimate =
  | { kind: 'estimate'; price: number }
  | { kind: 'hedged' }
  | { kind: 'unavailable' };

export function estimateFunderAsterLiquidation(
  positions: FunderAsterPerpPosition[],
  assets: FunderAsterPerpAsset[],
): FunderAsterLiquidationEstimate {
  const perps = positions.filter((position) => position.tradingProduct === 'perps');
  if (perps.length === 0) return { kind: 'unavailable' };
  // 全仓账户里多个合约共享余额，各合约强平价相互联动，公开数据无法反推。
  if (new Set(perps.map((position) => position.symbol)).size !== 1) return { kind: 'unavailable' };
  // 逐仓：每个仓位单独分配保证金，公开接口不返回逐仓保证金，无法反推。
  // 保证金模式未知（区块浏览器补充失败）时也不估算，避免把逐仓当全仓算错。
  if (perps.some((position) => !position.marginType || position.marginType === 'ISOLATED')) return { kind: 'unavailable' };
  const usdt = assets.filter((asset) => asset.asset === 'USDT');
  if (usdt.length !== 1 || !(usdt[0].walletBalance > 0)) return { kind: 'unavailable' };
  let longQty = 0, longCost = 0, shortQty = 0, shortCost = 0, mark = 0;
  for (const position of perps) {
    const quantity = Math.abs(Number(position.positionAmount));
    const entry = Number(position.entryPrice);
    if (!Number.isFinite(quantity) || quantity <= 0 || !Number.isFinite(entry) || entry <= 0) return { kind: 'unavailable' };
    const notional = Number(position.notionalValue);
    if (Number.isFinite(notional) && notional > 0) mark = Math.max(mark, notional / quantity);
    if (position.positionSide === 'LONG') { longQty += quantity; longCost += quantity * entry; }
    else if (position.positionSide === 'SHORT') { shortQty += quantity; shortCost += quantity * entry; }
    else return { kind: 'unavailable' };
  }
  const total = longQty + shortQty;
  const net = longQty - shortQty;
  if (total <= 0) return { kind: 'unavailable' };
  if (Math.abs(net) < total * ASTER_PERP_HEDGED_EXPOSURE_RATIO) return { kind: 'hedged' };
  const price = (longCost - shortCost - usdt[0].walletBalance)
    / (net - ASTER_PERP_ESTIMATED_MAINTENANCE_MARGIN_RATE * total);
  if (!Number.isFinite(price) || price <= 0) return { kind: 'unavailable' };
  // 与标记价相差超过 5 倍的估算没有参考意义（通常是对冲残余或保证金率档位不同）。
  if (mark > 0 && price > mark * 5) return { kind: 'unavailable' };
  return { kind: 'estimate', price };
}
/** 永续开仓均价的来源：默认读取 Aster；手动时为约定均价（客户前端标注“约定”）。 */
export const FUNDER_ASTER_ENTRY_PRICE_MODES = ['auto', 'manual'] as const;
export type FunderAsterEntryPriceMode = (typeof FUNDER_ASTER_ENTRY_PRICE_MODES)[number];
export const FUNDER_ASTER_MANUAL_ENTRY_PRICE_MAX = 50;

export type FunderOnchainProofConfig = {
  orderId: number;
  segmentId: string;
  chainId: 1;
  /** 多个钱包地址；address 始终等于第一个，兼容旧读取方。 */
  addresses: string[];
  address: string | null;
  tokens: FunderOnchainProofSymbol[];
  /** 同时查询该地址在 Aster 的永续账户余额与持仓（默认关闭）。 */
  queryPerps: boolean;
  /** 永续开仓均价来源，默认读取 Aster。 */
  entryPriceMode: FunderAsterEntryPriceMode;
  /** 手动模式下的约定均价，按合约（如 ETHUSDT）索引。 */
  manualEntryPrices: Record<string, string>;
  /** 客户前端是否显示推算的预估强平价（默认显示）；关闭时标注以区块浏览器为准。 */
  showLiquidationPrice: boolean;
  updatedAt: string | null;
};
/** 新建订单前的窗口内暂存，订单创建成功后才关联正式记录。 */
export type FunderOnchainProofDraft = {
  addresses: string[];
  address: string;
  tokens: FunderOnchainProofSymbol[];
  queryPerps?: boolean;
  entryPriceMode?: FunderAsterEntryPriceMode;
  manualEntryPrices?: Record<string, string>;
  showLiquidationPrice?: boolean;
};

/** 约定均价：合约名 2–40 位大写字母数字，价格为正数；空值视为未设置；任一非法返回 null。 */
export function normalizeFunderAsterManualEntryPrices(value: unknown): Record<string, string> | null {
  if (value == null) return {};
  if (typeof value !== 'object' || Array.isArray(value)) return null;
  const out: Record<string, string> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw !== 'string') return null;
    const price = raw.trim();
    if (!price) continue;
    if (!/^[A-Z0-9]{2,40}$/.test(key)) return null;
    if (!/^\d{1,12}(\.\d{1,12})?$/.test(price) || !(Number(price) > 0)) return null;
    out[key] = price;
  }
  return Object.keys(out).length > FUNDER_ASTER_MANUAL_ENTRY_PRICE_MAX ? null : out;
}

export function normalizeFunderOnchainProofAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const address = value.trim().toLowerCase();
  return /^0x[a-f0-9]{40}$/.test(address) ? address : null;
}

/** 多地址列表：1–10 个，去重；任一非法返回 null。 */
export function normalizeFunderOnchainProofAddresses(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const out: string[] = [];
  for (const item of input) {
    const address = normalizeFunderOnchainProofAddress(item);
    if (!address) return null;
    if (!out.includes(address)) out.push(address);
  }
  if (out.length < 1 || out.length > FUNDER_ONCHAIN_PROOF_MAX_ADDRESSES) return null;
  return out;
}
export function normalizeFunderOnchainProofSegmentId(value: unknown): string | null {
  if (value == null || value === '') return FUNDER_ONCHAIN_PROOF_PRIMARY_SEGMENT;
  if (typeof value !== 'string' || value.length > 48 || !/^[a-zA-Z0-9_-]+$/.test(value)) return null;
  return value;
}

export function normalizeFunderOnchainProofTokens(value: unknown): FunderOnchainProofSymbol[] | null {
  if (!Array.isArray(value) || value.length > FUNDER_ONCHAIN_PROOF_SYMBOLS.length) return null;
  const allowed = new Set<string>(FUNDER_ONCHAIN_PROOF_SYMBOLS);
  if (value.some((symbol) => typeof symbol !== 'string' || !allowed.has(symbol))) return null;
  return Array.from(new Set(value)) as FunderOnchainProofSymbol[];
}

/** 两链 ETH 精度均为 18。任一链未成功读取时不返回部分合计，更不能把失败算成 0。 */
export function sumFunderOnchainProofEthBalances(results: FunderOnchainProofResult[]): string | null {
  if (results.length !== FUNDER_ONCHAIN_PROOF_NETWORKS.length || results.some((result) => result.error)) return null;
  const byChain = new Map(results.map((result) => [result.chainId, result]));
  const values: bigint[] = [];
  for (const network of FUNDER_ONCHAIN_PROOF_NETWORKS) {
    const eth = byChain.get(network.chainId)?.tokens.find((token) => token.symbol === 'ETH');
    if (!eth || eth.decimals !== 18 || !eth.balance || !/^\d+(\.\d+)?$/.test(eth.balance)) return null;
    const [integer, fraction = ''] = eth.balance.split('.');
    if (fraction.length > 18) return null;
    values.push(BigInt(integer) * 10n ** 18n + BigInt(fraction.padEnd(18, '0')));
  }
  const total = values.reduce((sum, value) => sum + value, 0n);
  const integer = total / 10n ** 18n;
  const fraction = (total % 10n ** 18n).toString().padStart(18, '0').replace(/0+$/, '');
  return fraction ? `${integer}.${fraction}` : integer.toString();
}
