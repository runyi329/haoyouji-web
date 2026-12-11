import type { Express, Request, Response } from "express";

const WBNB_ADDRESS = "0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c";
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
let priceRefreshPromise: Promise<void> | null = null;

function normalizeAddress(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!ADDRESS_PATTERN.test(trimmed)) return null;
  return trimmed.toLowerCase();
}

async function fetchDexScreenerBatch(addresses: string[]): Promise<void> {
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
      if (String(pair?.chainId || "").toLowerCase() !== "bsc") continue;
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
        address,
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

async function fetchBnbFallback(): Promise<TokenPrice | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6_000);
  try {
    const response = await fetch("https://api.coinbase.com/v2/prices/BNB-USD/spot", {
      headers: { accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const data = (await response.json()) as { data?: { amount?: string } };
    const usd = Number(data?.data?.amount);
    if (!Number.isFinite(usd) || usd <= 0) return null;
    return {
      usd,
      symbol: "BNB",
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

async function refreshMissingPrices(addresses: string[]): Promise<void> {
  const now = Date.now();
  const missing = addresses.filter((address) => {
    const cached = priceCache.get(address);
    return !cached || now - cached.fetchedAt > CACHE_TTL_MS;
  });
  if (!missing.length) return;
  if (!priceRefreshPromise) {
    priceRefreshPromise = (async () => {
      for (let index = 0; index < missing.length; index += DEXSCREENER_BATCH_SIZE) {
        await fetchDexScreenerBatch(missing.slice(index, index + DEXSCREENER_BATCH_SIZE));
      }
    })();
  }
  try {
    await priceRefreshPromise;
  } finally {
    priceRefreshPromise = null;
  }
}

export function registerDappTokenPrices(app: Express) {
  app.get("/api/dapp/token-prices", async (req: Request, res: Response) => {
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

    const nativeFallback = await fetchBnbFallback();
    if (nativeFallback) priceCache.set(WBNB_ADDRESS, nativeFallback);
    const tokenAddresses = requested.filter((address) => address !== WBNB_ADDRESS);
    const allAddresses = Array.from(new Set([
      ...tokenAddresses,
      ...(nativeFallback ? [] : [WBNB_ADDRESS]),
    ]));
    try {
      await refreshMissingPrices(allAddresses);
    } catch (error) {
      console.warn("[DApp价格] DexScreener 获取失败，继续返回已有缓存:", error instanceof Error ? error.message : error);
    }

    const prices: Record<string, { usd: number; symbol: string; iconUrl: string; liquidityUsd: number } | null> = {};
    for (const address of requested) {
      const cached = priceCache.get(address);
      prices[address] = cached && cached.usd != null
        ? {
            usd: cached.usd,
            symbol: address === WBNB_ADDRESS ? "WBNB" : cached.symbol,
            iconUrl: cached.iconUrl,
            liquidityUsd: cached.liquidityUsd,
          }
        : null;
    }
    const native = priceCache.get(WBNB_ADDRESS);

    res.setHeader("Cache-Control", "public, max-age=30");
    res.json({
      nativeUsd: native?.usd ?? null,
      prices,
      fetchedAt: new Date().toISOString(),
    });
  });
}
