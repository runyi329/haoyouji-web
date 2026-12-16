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
export type FunderOnchainProofConfig = {
  orderId: number;
  segmentId: string;
  chainId: 1;
  /** 多个钱包地址；address 始终等于第一个，兼容旧读取方。 */
  addresses: string[];
  address: string | null;
  tokens: FunderOnchainProofSymbol[];
  updatedAt: string | null;
};
/** 新建订单前的窗口内暂存，订单创建成功后才关联正式记录。 */
export type FunderOnchainProofDraft = {
  addresses: string[];
  address: string;
  tokens: FunderOnchainProofSymbol[];
};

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
