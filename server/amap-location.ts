const AMAP_BASE = "https://restapi.amap.com/v3";
const SEARCH_CACHE_TTL_MS = 10 * 60 * 1000;
const REVERSE_CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_LIMIT = 300;
const REQUEST_TIMEOUT_MS = 6_000;

export type AmapLocationPlace = {
  id: string;
  name: string;
  detail: string;
  value: string;
  lat: number;
  lon: number;
};

export type AmapSearchInput = {
  keyword: string;
  city?: string;
  lat?: number;
  lon?: number;
};

export type AmapReverseInput = {
  lat: number;
  lon: number;
};

type CacheEntry = { expiresAt: number; value: unknown };
const cache = new Map<string, CacheEntry>();

function getAmapKey() {
  return process.env.AMAP_WEB_SERVICE_KEY || process.env.GAODE_WEB_SERVICE_KEY || "";
}

function text(value: unknown): string {
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join("");
  if (typeof value === "string" || typeof value === "number") return String(value).trim();
  return "";
}

function uniqueParts(values: unknown[], exclude = "") {
  const seen = new Set<string>();
  return values
    .map(text)
    .filter((value) => {
      if (!value || value === exclude || seen.has(value)) return false;
      seen.add(value);
      return true;
    })
    .slice(0, 3);
}

function readCache<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  return entry.value as T;
}

function writeCache(key: string, value: unknown, ttlMs: number) {
  if (cache.size >= CACHE_LIMIT) {
    const now = Date.now();
    for (const [cachedKey, entry] of cache) {
      if (entry.expiresAt <= now) cache.delete(cachedKey);
    }
    while (cache.size >= CACHE_LIMIT) {
      const oldestKey = cache.keys().next().value;
      if (!oldestKey) break;
      cache.delete(oldestKey);
    }
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function parseLocation(raw: unknown): { lat: number; lon: number } | null {
  const [lon, lat] = text(raw).split(",").map(Number);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  return { lat, lon };
}

function placeValue(name: string, detail: string) {
  return `${name}${detail ? ` · ${detail}` : ""}`.slice(0, 120);
}

function searchPlaceFromPoi(poi: any): AmapLocationPlace | null {
  const name = text(poi?.name);
  const point = parseLocation(poi?.location);
  if (!name || !point) return null;
  const detail = uniqueParts([poi?.address, poi?.adname], name).join(" · ");
  return {
    id: `amap-${text(poi?.id) || `${point.lon},${point.lat}`}`,
    name,
    detail,
    value: placeValue(name, detail),
    lat: point.lat,
    lon: point.lon,
  };
}

function reversePlaceFromPoi(poi: any, township: string, district: string, city: string): AmapLocationPlace | null {
  const name = text(poi?.name);
  const point = parseLocation(poi?.location);
  if (!name || !point) return null;
  const detail = uniqueParts([poi?.address, township, district], name).join(" · ");
  return {
    id: `amap-${text(poi?.id) || `${point.lon},${point.lat}`}`,
    name,
    detail,
    value: placeValue(name, detail),
    lat: point.lat,
    lon: point.lon,
  };
}

function reverseCurrentPlace(poi: any, township: string, district: string, city: string): AmapLocationPlace | null {
  const name = text(poi?.name) || township || district || city || "当前位置";
  const point = parseLocation(poi?.location);
  if (!point) return null;
  const detail = uniqueParts([township, district, city], name).join(" · ");
  return {
    id: `amap-${text(poi?.id) || `${point.lon},${point.lat}`}`,
    name,
    detail,
    value: placeValue(name, detail),
    lat: point.lat,
    lon: point.lon,
  };
}

async function amapGet(path: string, params: Record<string, string>) {
  const key = getAmapKey();
  if (!key) throw new Error("AMAP_WEB_SERVICE_KEY 未配置");
  const url = new URL(`${AMAP_BASE}${path}`);
  url.searchParams.set("key", key);
  for (const [name, value] of Object.entries(params)) {
    if (value !== "") url.searchParams.set(name, value);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url.toString(), { signal: controller.signal });
    if (!response.ok) throw new Error(`高德接口 HTTP ${response.status}`);
    const data = await response.json();
    if (String(data?.status) !== "1") {
      throw new Error(text(data?.info) || "高德接口返回异常");
    }
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function searchAmapPlaces(input: AmapSearchInput): Promise<AmapLocationPlace[]> {
  const keyword = text(input.keyword);
  if (keyword.length < 2) return [];

  const city = text(input.city);
  const lat = Number.isFinite(input.lat) ? Number(input.lat) : undefined;
  const lon = Number.isFinite(input.lon) ? Number(input.lon) : undefined;
  const cacheKey = `search:${keyword}:${city}:${lat ?? ""}:${lon ?? ""}`;
  const cached = readCache<AmapLocationPlace[]>(cacheKey);
  if (cached) return cached;

  const params: Record<string, string> = {
    keywords: keyword,
    offset: "12",
    page: "1",
    extensions: "all",
    children: "0",
  };
  if (city) {
    params.city = city;
    // 当前城市只做优先，不锁死；这样在北京也能搜索并选择上海、广州等外地地点。
    params.citylimit = "false";
  }
  if (lat !== undefined && lon !== undefined) {
    params.location = `${lon},${lat}`;
    params.sortrule = "distance";
  }

  const data = await amapGet("/place/text", params);
  const pois = Array.isArray(data?.pois) ? data.pois : [];
  const seen = new Set<string>();
  const places: AmapLocationPlace[] = [];
  for (const poi of pois) {
    const place = searchPlaceFromPoi(poi);
    if (!place || seen.has(place.value)) continue;
    seen.add(place.value);
    places.push(place);
    if (places.length >= 12) break;
  }
  writeCache(cacheKey, places, SEARCH_CACHE_TTL_MS);
  return places;
}

export async function reverseAmapLocation(input: AmapReverseInput): Promise<{
  current: AmapLocationPlace | null;
  nearby: AmapLocationPlace[];
}> {
  const lat = Number(input.lat);
  const lon = Number(input.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return { current: null, nearby: [] };
  }

  // 约 1 米精度作为缓存键，避免同一地点反复消耗逆地理配额。
  const cacheKey = `reverse:${lat.toFixed(5)}:${lon.toFixed(5)}`;
  const cached = readCache<{ current: AmapLocationPlace | null; nearby: AmapLocationPlace[] }>(cacheKey);
  if (cached) return cached;

  const data = await amapGet("/geocode/regeo", {
    location: `${lon},${lat}`,
    extensions: "all",
    radius: "1000",
    roadlevel: "0",
  });
  const regeocode = data?.regeocode;
  if (!regeocode) {
    const empty = { current: null, nearby: [] };
    writeCache(cacheKey, empty, REVERSE_CACHE_TTL_MS);
    return empty;
  }

  const component = regeocode?.addressComponent || {};
  const province = text(component.province);
  const city = text(component.city) || province;
  const district = text(component.district);
  const township = text(component.township);
  const pois = Array.isArray(regeocode?.pois) ? regeocode.pois : [];
  const currentPoi = pois[0];
  const current = currentPoi
    ? reverseCurrentPlace(currentPoi, township, district, city)
    : {
        id: `amap-${lat.toFixed(5)},${lon.toFixed(5)}`,
        name: township || district || city || "当前位置",
        detail: uniqueParts([township, district, city]).join(" · "),
        value: placeValue(township || district || city || "当前位置", uniqueParts([township, district, city]).join(" · ")),
        lat,
        lon,
      };

  const seen = new Set<string>();
  if (current) seen.add(current.value);
  const nearby: AmapLocationPlace[] = [];
  for (const poi of pois.slice(1)) {
    const place = reversePlaceFromPoi(poi, township, district, city);
    if (!place || seen.has(place.value)) continue;
    seen.add(place.value);
    nearby.push(place);
    if (nearby.length >= 8) break;
  }

  const result = { current, nearby };
  writeCache(cacheKey, result, REVERSE_CACHE_TTL_MS);
  return result;
}
