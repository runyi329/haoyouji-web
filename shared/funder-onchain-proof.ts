export const FUNDER_ONCHAIN_PROOF_LEDGER_ID = 52;
export const FUNDER_ONCHAIN_PROOF_CHAIN_ID = 1;
export const FUNDER_ONCHAIN_PROOF_PRIMARY_SEGMENT = '__primary__';

export const FUNDER_ONCHAIN_PROOF_TOKENS = [
  { symbol: 'ETH', name: 'Ethereum', decimals: 18, contract: null },
  { symbol: 'USDT', name: 'Tether USD', decimals: 6, contract: '0xdac17f958d2ee523a2206206994597c13d831ec7' },
  { symbol: 'USDC', name: 'USD Coin', decimals: 6, contract: '0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48' },
  { symbol: 'WBTC', name: 'Wrapped Bitcoin', decimals: 8, contract: '0x2260fac5e5542a773aa44fbcfedf7c193bc2c599' },
  { symbol: 'LINK', name: 'Chainlink', decimals: 18, contract: '0x514910771af9ca656af840dff83e8264ecf986ca' },
] as const;

export const FUNDER_ONCHAIN_PROOF_BSC_CHAIN_ID = 56;
export const FUNDER_ONCHAIN_PROOF_BSC_ETH = {
  symbol: 'ETH', name: 'Binance-Peg Ethereum Token', decimals: 18,
  contract: '0x2170ed0880ac9a755fd29b2688956bd959f933f8',
} as const;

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
    tokens: [FUNDER_ONCHAIN_PROOF_BSC_ETH],
  },
] as const;
export type FunderOnchainProofChainId = 1 | 56;

export const FUNDER_ONCHAIN_PROOF_SYMBOLS = ['ETH', 'USDT', 'USDC', 'WBTC', 'LINK'] as const;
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
export type FunderOnchainProofConfig = {
  orderId: number;
  segmentId: string;
  chainId: 1;
  address: string | null;
  tokens: FunderOnchainProofSymbol[];
  updatedAt: string | null;
};
/** 新建订单前的窗口内暂存，订单创建成功后才关联正式记录。 */
export type FunderOnchainProofDraft = {
  address: string;
  tokens: FunderOnchainProofSymbol[];
};

export function normalizeFunderOnchainProofAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const address = value.trim().toLowerCase();
  return /^0x[a-f0-9]{40}$/.test(address) ? address : null;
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
