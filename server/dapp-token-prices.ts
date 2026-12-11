import type { Express, Request, Response } from "express";

type ChainConfig = {
  key: "bsc" | "ethereum";
  chainId: number;
  dexScreenerChain: string;
  nativeSymbol: string;
  nativeCoinbaseSymbol: string;
  wrappedNative: string;
  stablecoins: Record<string, string>;
};

const CHAINS: Record<string, ChainConfig> = {
  bsc: {
    key: "bsc",
    chainId: 56,
    dexScreenerChain: "bsc",
    nativeSymbol: "BNB",
    nativeCoinbaseSymbol: "BNB",
    wrappedNative: "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c",
    stablecoins: {
      "0x55d398326f99059ff775485246999027b3197955": "USDT",
    },
  },
  ethereum: {
    key: "ethereum",
    chainId: 1,
    dexScreenerChain: "ethereum",
    nativeSymbol: "ETH",
    nativeCoinbaseSymbol: "ETH",
    wrappedNative: "0xc02aaa39b223fe8d0a0e5c4f27ead9083c756cc2",
    stablecoins: {
      "0xdac17f958d2ee523a2206206994597c13d831ec7": "USDT",
      "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48": "USDC",
    },
  },
};

const DEFAULT_CHAIN = CHAINS.bsc;
const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;
const MAX_CONTRACTS = 40;
const CACHE_TTL_MS = 60_000;
const DEXSCREENER_BATCH_SIZE = 30;

type TokenPrice = {
  usd: number | null;
  symbol: string;
  iconUrl: string;
  liquidityUsd: number;
  pairAddress: string;
  fetchedAt: number;
};

const priceCache = new Map<string, TokenPrice>();
const priceRefreshPromises = new Map<string, Promise<void>>();

function normalizeAddress(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!ADDRESS_PATTERN.test(trimmed)) return null;
  return trimmed.toLowerCase();
}

function resolveChain(value: unknown): ChainConfig {
  const key = String(value || "").trim().toLowerCase();
  if (key === "1" || key === "ethereum" || key === "eth") return CHAINS.ethereum;
  return CHAINS.bsc;
}

function cacheKey(chain: ChainConfig, address: string): string {
  return `${chain.key}:${address.toLowerCase()}`;
}

async function fetchDexScreenerBatch(chain: ChainConfig, addresses: string[]): Promise<void> {
  if (!addresses.length) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8_000);
  try {
    const response = await fetch(
      `https://api.dexscreener.com/latest/dex/tokens/${addresses.join(",")}`,
      {
        headers: {
          accept: "application/json",
          "user-agent": "Mozilla/5.0 (compatible; HaoyoujiDapp/1.0)",
        },
        signal: controller.signal,
      },
    );
    if (!response.ok) throw new Error(`DexScreener HTTP ${response.status}`);
    const data = (await response.json()) as { pairs?: any[] };
    const wanted = new Set(addresses);
    const best = new Map<string, TokenPrice>();

    for (const pair of Array.isArray(data.pairs) ? data.pairs : []) {
      if (String(pair?.chainId || "").toLowerCase() !== chain.dexScreenerChain) continue;
      const base = normalizeAddress(pair?.baseToken?.address);
      if (!base || !wanted.has(base)) continue;
      const usd = Number(pair?.priceUsd);
      if (!Number.isFinite(usd) || usd <= 0) continue;
      const liquidityUsd = Number(pair?.liquidity?.usd) || 0;
      const prior = best.get(base);
      if (!prior || liquidityUsd > prior.liquidityUsd) {
        best.set(base, {
          usd,
          symbol: String(pair?.baseToken?.symbol || ""),
          iconUrl: String(pair?.info?.imageUrl || ""),
          liquidityUsd,
          pairAddress: String(pair?.pairAddress || ""),
          fetchedAt: Date.now(),
        });
      }
    }

    const now = Date.now();
    for (const address of addresses) {
      const found = best.get(address);
      priceCache.set(
        cacheKey(chain, address),
        found || {
          usd: null,
          symbol: "",
          iconUrl: "",
          liquidityUsd: 0,
          pairAddress: "",
          fetchedAt: now,
        },
      );
    }
  } finally {
    clearTimeout(timer);
  }
}

async function fetchNativeFallback(chain: ChainConfig): Promise<TokenPrice | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6_000);
  try {
    const response = await fetch(`https://api.coinbase.com/v2/prices/${chain.nativeCoinbaseSymbol}-USD/spot`, {
      headers: { accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { data?: { amount?: string } };
    const usd = Number(data?.data?.amount);
    if (!Number.isFinite(usd) || usd <= 0) return null;
    return {
      usd,
      symbol: chain.nativeSymbol,
      iconUrl: "",
      liquidityUsd: 0,
      pairAddress: "",
      fetchedAt: Date.now(),
    };
  } catch (error) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function refreshMissingPrices(chain: ChainConfig, addresses: string[]): Promise<void> {
  const now = Date.now();
  const missing = addresses.filter((address) => {
    const cached = priceCache.get(cacheKey(chain, address));
    return !cached || now - cached.fetchedAt > CACHE_TTL_MS;
  });
  if (!missing.length) return;
  let promise = priceRefreshPromises.get(chain.key);
  if (!promise) {
    promise = (async () => {
      for (let index = 0; index < missing.length; index += DEXSCREENER_BATCH_SIZE) {
        await fetchDexScreenerBatch(chain, missing.slice(index, index + DEXSCREENER_BATCH_SIZE));
      }
    })();
    priceRefreshPromises.set(chain.key, promise);
  }
  try {
    await promise;
  } finally {
    priceRefreshPromises.delete(chain.key);
  }
}

export function registerDappTokenPrices(app: Express) {
  app.get("/api/dapp/token-prices", async (req: Request, res: Response) => {
    const chain = resolveChain(req.query.chain);
    const raw = typeof req.query.contracts === "string" ? req.query.contracts : "";
    const requested: string[] = [];
    const seen = new Set<string>();
    for (const value of raw.split(",")) {
      const address = normalizeAddress(value);
      if (!address || seen.has(address)) continue;
      seen.add(address);
      requested.push(address);
      if (requested.length >= MAX_CONTRACTS) break;
    }

    const nativeFallback = await fetchNativeFallback(chain);
    if (nativeFallback) priceCache.set(cacheKey(chain, chain.wrappedNative), nativeFallback);
    const tokenAddresses = requested.filter((address) => address !== chain.wrappedNative);
    const allAddresses = Array.from(new Set([
      ...tokenAddresses,
      ...(nativeFallback ? [] : [chain.wrappedNative]),
    ]));
    try {
      await refreshMissingPrices(chain, allAddresses);
    } catch (error) {
      console.warn(`[DApp价格] ${chain.key} DexScreener 获取失败，继续返回已有缓存:`, error instanceof Error ? error.message : error);
    }

    const prices: Record<string, { usd: number; symbol: string; iconUrl: string; liquidityUsd: number } | null> = {};
    for (const address of requested) {
      const cached = priceCache.get(cacheKey(chain, address));
      const stableSymbol = chain.stablecoins[address];
      const usd = cached && cached.usd != null && cached.usd > 0 ? cached.usd : (stableSymbol ? 1 : null);
      prices[address] = usd != null
        ? {
            usd,
            symbol: address === chain.wrappedNative ? `W${chain.nativeSymbol}` : (cached?.symbol || stableSymbol || ""),
            iconUrl: cached?.iconUrl || "",
            liquidityUsd: cached?.liquidityUsd || 0,
          }
        : null;
    }
    const native = priceCache.get(cacheKey(chain, chain.wrappedNative));

    res.setHeader("Cache-Control", "public, max-age=30");
    res.json({
      chain: chain.key,
      chainId: chain.chainId,
      nativeUsd: native && native.usd != null && native.usd > 0 ? native.usd : null,
      prices,
      fetchedAt: new Date().toISOString(),
    });
  });
}
