export const DAPP_CHAIN_LABELS: Record<number, string> = {
  1: "Ethereum",
  56: "BSC",
  8217: "Kaia",
  196: "X Layer",
  137: "Polygon",
  42161: "Arbitrum One",
  8453: "Base",
  43114: "Avalanche C",
  42220: "Celo",
  25: "Cronos",
  1030: "Conflux",
};

export const DAPP_CHAIN_IDS = new Set(Object.keys(DAPP_CHAIN_LABELS).map(Number));

export function normalizeDappChainId(value: unknown): number | null {
  const chainId = Number(value);
  return DAPP_CHAIN_IDS.has(chainId) ? chainId : null;
}
