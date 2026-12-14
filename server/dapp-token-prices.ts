import type { Express, Request, Response } from "express";

type ChainConfig = {
  key: string;
  chainId: number;
  dexScreenerChain: string;
  nativeSymbol: string;
  nativeCoinbaseSymbol: string;
  wrappedNative: string | null;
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
  kaia: {
    key: "kaia",
    chainId: 8217,
    dexScreenerChain: "kaia",
    nativeSymbol: "KAIA",
    nativeCoinbaseSymbol: "KAIA",
    wrappedNative: null,
    stablecoins: {
      "0xd077a400968890eacc75cdc901f0356c943e4fdb": "USDT",
    },
  },
  xlayer: {
    key: "xlayer",
    chainId: 196,
    dexScreenerChain: "xlayer",
    nativeSymbol: "OKB",
    nativeCoinbaseSymbol: "",
    wrappedNative: null,
    stablecoins: {
      "0x1e4a5963abfd975d8c9021ce480b42188849d41d": "USDT",
    },
  },
  polygon: {
    key: "polygon",
    chainId: 137,
    dexScreenerChain: "polygon",
    nativeSymbol: "POL",
    nativeCoinbaseSymbol: "POL",
    wrappedNative: "0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270",
    stablecoins: {
      "0xc2132d05d31c914a87c6611c10748aeb04b58e8f": "USDT",
      "0x3c499c542cef5e3811e1192ce70d8cc03d5c3359": "USDC",
    },
  },
  arbitrum: {
    key: "arbitrum",
    chainId: 42161,
    dexScreenerChain: "arbitrum",
    nativeSymbol: "ETH",
    nativeCoinbaseSymbol: "ETH",
    wrappedNative: "0x82af49447d8a07e3bd95bd0d56f35241523fbab1",
    stablecoins: {
      "0xfd086bc7cd5c481dcc9c85ebe478a1c0b69fcbb9": "USDT",
      "0xaf88d065e77c8cc2239327c5edb3a432268e5831": "USDC",
    },
  },
  base: {
    key: "base",
    chainId: 8453,
    dexScreenerChain: "base",
    nativeSymbol: "ETH",
    nativeCoinbaseSymbol: "ETH",
    wrappedNative: "0x4200000000000000000000000000000000000006",
    stablecoins: {
      "0xfde4c96c8593536e31f229ea8f37b2ada2699bb2": "USDT",
      "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913": "USDC",
    },
  },
  avalanche: {
    key: "avalanche",
    chainId: 43114,
    dexScreenerChain: "avalanche",
    nativeSymbol: "AVAX",
    nativeCoinbaseSymbol: "AVAX",
    wrappedNative: "0xb31f66aa3c1e785363f0875a1b74e27b85fd66c7",
    stablecoins: {
      "0x9702230a8ea53601f5cd2dc00fdbc13d4df4a8c7": "USDT",
      "0xb97ef9ef8734c71904d8002f8b6bc66dd9c48a6e": "USDC",
    },
  },
  celo: {
    key: "celo",
    chainId: 42220,
    dexScreenerChain: "celo",
    nativeSymbol: "CELO",
    nativeCoinbaseSymbol: "CELO",
    wrappedNative: "0x471ece3750da237f93b8e339c536989b8978a438",
    stablecoins: {
      "0x48065fbbe25f71c9282ddf5e1cd6d6a887483d5e": "USDT",
      "0xceba9300f2b948710d2653dd7b07f33a8b32118c": "USDC",
    },
  },
  cronos: {
    key: "cronos",
    chainId: 25,
    dexScreenerChain: "cronos",
    nativeSymbol: "CRO",
    nativeCoinbaseSymbol: "CRO",
    wrappedNative: "0x5c7f8a570d578ed84e63fdfa7b1ee72deae1ae23",
    stablecoins: {
      "0x66e428c3f67a68878562e79a0234c1f83c208770": "USDT",
      "0xc21223249ca28397b4b6541dffaecc539bff0c59": "USDC",
    },
  },
  conflux: {
    key: "conflux",
    chainId: 1030,
    dexScreenerChain: "conflux",
    nativeSymbol: "CFX",
    nativeCoinbaseSymbol: "CFX",
    wrappedNative: "0x14b2d3bc65e74dae1030eafd8ac30c533c976a9b",
    stablecoins: {
      "0xaf37e8b6c9ed7f6318979f56fc287d76c30847ff": "USDT",
    },
  },
  plasma: {
    key: "plasma",
    chainId: 9745,
    dexScreenerChain: "plasma",
    nativeSymbol: "XPL",
    nativeCoinbaseSymbol: "XPL",
    wrappedNative: null,
    stablecoins: {
      "0x2d661c89d812261039af9764eceaaee884f5f67f": "USDC",
      "0xb8ce59fc3717ada4c02eadf9682a9e934f625ebb": "USDT0",
    },
  },
  flare: {
    key: "flare",
    chainId: 14,
    dexScreenerChain: "flare",
    nativeSymbol: "FLR",
    nativeCoinbaseSymbol: "FLR",
    wrappedNative: null,
    stablecoins: {},
  },
  bob: {
    key: "bob",
    chainId: 60808,
    dexScreenerChain: "bob",
    nativeSymbol: "ETH",
    nativeCoinbaseSymbol: "ETH",
    wrappedNative: null,
    stablecoins: {
      "0xe75d0fb2c24a55ca1e3f96781a2bcc7bdba058f0": "USDC.e",
      "0x05d032ac25d322df992303dca074ee7392c117b9": "USDT",
    },
  },
  boba: {
    key: "boba",
    chainId: 288,
    dexScreenerChain: "boba",
    nativeSymbol: "ETH",
    nativeCoinbaseSymbol: "ETH",
    wrappedNative: null,
    stablecoins: {
      "0x5de1677344d3cb0d7d465c10b72a8f60699c062d": "USDT",
      "0x66a2a913e447d6b4bf33efbec43aaef87890fbbc": "USDC",
    },
  },
  berachain: {
    key: "berachain",
    chainId: 80094,
    dexScreenerChain: "berachain",
    nativeSymbol: "BERA",
    nativeCoinbaseSymbol: "BERA",
    wrappedNative: null,
    stablecoins: {},
  },
  bitlayer: {
    key: "bitlayer",
    chainId: 200901,
    dexScreenerChain: "bitlayer",
    nativeSymbol: "BTC",
    nativeCoinbaseSymbol: "BTC",
    wrappedNative: null,
    stablecoins: {
      "0xfe9f969faf8ad72a83b761138bf25de87eff9dd2": "USDT",
      "0xf8c374ce88a3be3d374e8888349c7768b607c755": "USDC",
    },
  },
  optimism: {
    key: "optimism",
    chainId: 10,
    dexScreenerChain: "optimism",
    nativeSymbol: "ETH",
    nativeCoinbaseSymbol: "ETH",
    wrappedNative: "0x4200000000000000000000000000000000000006",
    stablecoins: {
      "0x94b008aa00579c1307b0ef2c499ad98a8ce58e58": "USDT",
      "0x0b2c639c533813f4aa9d7837caf62653d097ff85": "USDC",
    },
  },
  monad: {
    key: "monad",
    chainId: 143,
    dexScreenerChain: "monad",
    nativeSymbol: "MON",
    nativeCoinbaseSymbol: "MON",
    wrappedNative: "0x3bd359c1119da7da1d913d1c4d2b7c461115433a",
    stablecoins: {
      "0x754704bc059f8c67012fed69bc8a327a5aafb603": "USDC",
      "0xe7cd86e13ac4309349f30b3435a9d337750fc82d": "USDT0",
    },
  },
  ink: {
    key: "ink",
    chainId: 57073,
    dexScreenerChain: "ink",
    nativeSymbol: "ETH",
    nativeCoinbaseSymbol: "ETH",
    wrappedNative: "0x4200000000000000000000000000000000000006",
    stablecoins: {
      "0xf1815bd50389c46847f0bda824ec8da914045d14": "USDC.e",
      "0x0200c29006150606b650577bbe7b6248f58470c1": "USDT0",
    },
  },
  mantle: {
    key: "mantle",
    chainId: 5000,
    dexScreenerChain: "mantle",
    nativeSymbol: "MNT",
    nativeCoinbaseSymbol: "",
    wrappedNative: "0x78c1b0c915c4faa5fffa6cabf0219da63d7f4cb8",
    stablecoins: {
      "0x201eba5cc46d216ce6dc03f6a759e8e766e956ae": "USDT",
      "0x09bc4e0d864854c6afb6eb9a9cdf58ac190d0df9": "USDC",
      "0x779ded0c9e1022225f8e0630b35a9b54be713736": "USDT0",
    },
  },
};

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

function resolveChain(value: unknown): ChainConfig | null {
  const key = String(value || "").trim().toLowerCase();
  for (const chain of Object.values(CHAINS)) {
    if (chain.key === key || String(chain.chainId) === key) return chain;
  }
  return null;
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
  if (!chain.nativeCoinbaseSymbol) return null;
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
  app.get("/api/dapp/tonconnect-manifest", (req: Request, res: Response) => {
    const forwardedProto = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
    const protocol = forwardedProto === "http" || forwardedProto === "https" ? forwardedProto : req.protocol;
    const host = String(req.get("host") || "").trim();
    const origin = /^[a-z0-9.-]+(?::\d+)?$/i.test(host)
      ? `${protocol}://${host}`
      : "https://www.jiangyuchen.cn";
    res.setHeader("Cache-Control", "public, max-age=60");
    res.setHeader("Vary", "Host");
    res.json({
      url: `${origin}/dapp/`,
      name: "脉动网 DApp",
      iconUrl: "https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/dapp/tonconnect-icon-20261214.png",
      termsOfUseUrl: `${origin}/`,
      privacyPolicyUrl: `${origin}/`,
    });
  });

  app.get("/api/dapp/token-prices", async (req: Request, res: Response) => {
    const chain = resolveChain(req.query.chain);
    if (!chain) {
      res.setHeader("Cache-Control", "public, max-age=30");
      res.json({
        chain: "",
        chainId: null,
        nativeUsd: null,
        prices: {},
        fetchedAt: new Date().toISOString(),
      });
      return;
    }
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
    if (nativeFallback && chain.wrappedNative) {
      priceCache.set(cacheKey(chain, chain.wrappedNative), nativeFallback);
    }
    const tokenAddresses = requested.filter((address) => address !== chain.wrappedNative);
    const allAddresses = Array.from(new Set([
      ...tokenAddresses,
      ...(nativeFallback || !chain.wrappedNative ? [] : [chain.wrappedNative]),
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
      // 稳定币偶尔会命中低流动性交易对（例如 Base 上的 USDT），价格严重偏离 1 美元时以 1 美元计。
      const stableQuote = cached && cached.usd != null && cached.usd >= 0.9 && cached.usd <= 1.1 ? cached.usd : null;
      const usd = stableSymbol ? (stableQuote != null ? stableQuote : 1) : (cached && cached.usd != null && cached.usd > 0 ? cached.usd : null);
      prices[address] = usd != null
        ? {
            usd,
            symbol: address === chain.wrappedNative ? `W${chain.nativeSymbol}` : (stableSymbol || cached?.symbol || ""),
            iconUrl: cached?.iconUrl || "",
            liquidityUsd: cached?.liquidityUsd || 0,
          }
        : null;
    }
    const native = chain.wrappedNative ? priceCache.get(cacheKey(chain, chain.wrappedNative)) : nativeFallback;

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
