import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, MapPin, Navigation, PencilLine, Search, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { WK } from "./wangka-theme";

type LocationPlace = {
  id: string;
  name: string;
  detail: string;
  value: string;
  source: "current" | "nearby" | "search";
  lat?: number;
  lon?: number;
};

type GeoPoint = { lat: number; lon: number };

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function uniqueParts(values: string[], exclude: string) {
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

function placeFromPhoton(feature: any, source: LocationPlace["source"]): LocationPlace | null {
  const props = feature?.properties || {};
  const name = text(props.name)
    || text(props.street)
    || text(props.locality)
    || text(props.district)
    || text(props.city)
    || text(props.state)
    || text(props.country);
  if (!name) return null;
  const detail = uniqueParts(
    [text(props.street), text(props.locality), text(props.district), text(props.city), text(props.state)],
    name,
  ).join(" · ");
  return {
    id: `${source}-${String(props.osm_type || "")}-${String(props.osm_id || "")}-${name}`,
    name,
    detail,
    value: `${name}${detail ? ` · ${detail}` : ""}`.slice(0, 120),
    source,
  };
}

async function fetchPhotonSearch(keyword: string, point: GeoPoint | null, signal: AbortSignal): Promise<LocationPlace[]> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", keyword);
  url.searchParams.set("limit", "12");
  if (point) {
    url.searchParams.set("lat", String(point.lat));
    url.searchParams.set("lon", String(point.lon));
  }
  const response = await fetch(url.toString(), { signal });
  if (!response.ok) throw new Error("地点搜索暂不可用");
  const data = await response.json();
  const features = Array.isArray(data?.features) ? [...data.features] : [];
  features.sort((a, b) => {
    const aChina = String(a?.properties?.countrycode || "").toUpperCase() === "CN" ? 0 : 1;
    const bChina = String(b?.properties?.countrycode || "").toUpperCase() === "CN" ? 0 : 1;
    return aChina - bChina;
  });
  const seen = new Set<string>();
  return features
    .map((feature) => placeFromPhoton(feature, "search"))
    .filter((place): place is LocationPlace => {
      if (!place || seen.has(place.value)) return false;
      seen.add(place.value);
      return true;
    });
}

async function fetchCurrentPlace(point: GeoPoint): Promise<LocationPlace | null> {
  let photonPlace: LocationPlace | null = null;
  try {
    const response = await fetch(
      `https://photon.komoot.io/reverse?lon=${encodeURIComponent(String(point.lon))}&lat=${encodeURIComponent(String(point.lat))}&limit=1`,
    );
    if (response.ok) {
      const data = await response.json();
      photonPlace = placeFromPhoton(data?.features?.[0], "current");
    }
  } catch {
    // Photon 没有该坐标的 POI 时继续用行政区兜底。
  }
  try {
    const response = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(String(point.lat))}&longitude=${encodeURIComponent(String(point.lon))}&localityLanguage=zh`,
    );
    if (!response.ok) return photonPlace;
    const data = await response.json();
    const name = text(data?.locality) || text(data?.city) || text(data?.principalSubdivision) || "当前位置";
    const detail = uniqueParts(
      [text(data?.city), text(data?.principalSubdivision), text(data?.countryName)],
      name,
    ).join(" · ");
    const adminPlace: LocationPlace = {
      id: "current",
      name,
      detail,
      value: `${name}${detail ? ` · ${detail}` : ""}`.slice(0, 120),
      source: "current",
    };
    // Photon 对国内道路常返回英文名；优先保留中文 POI，英文时用中文行政区。
    if (photonPlace && /[\u4e00-\u9fff]/.test(photonPlace.name)) return photonPlace;
    return adminPlace;
  } catch {
    return photonPlace;
  }
}

async function fetchNearbyPlaces(point: GeoPoint): Promise<LocationPlace[]> {
  try {
    const response = await fetch(
      `https://photon.komoot.io/reverse?lon=${encodeURIComponent(String(point.lon))}&lat=${encodeURIComponent(String(point.lat))}&limit=20`,
    );
    if (!response.ok) return [];
    const data = await response.json();
    const features = Array.isArray(data?.features) ? data.features : [];
    const seen = new Set<string>();
    const places: LocationPlace[] = [];
    for (const feature of features) {
      // 附近地点只保留有名字的 POI/道路，避免出现纯门牌号。
      if (!text(feature?.properties?.name)) continue;
      const place = placeFromPhoton(feature, "nearby");
      if (!place || seen.has(place.value)) continue;
      seen.add(place.value);
      places.push(place);
      if (places.length >= 8) break;
    }
    return places;
  } catch {
    return [];
  }
}

function PlaceRow({
  place,
  selected,
  onClick,
}: {
  place: LocationPlace;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-[12px] bg-white px-3 py-3 text-left active:bg-[#FBF6F8]"
    >
      <span
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
        style={{ background: WK.primarySoft, color: WK.primary }}
      >
        <MapPin size={15} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium" style={{ color: WK.text }}>{place.name}</span>
        {place.detail ? (
          <span className="mt-0.5 block truncate text-[10px]" style={{ color: WK.muted }}>{place.detail}</span>
        ) : null}
      </span>
      {selected ? <Check size={16} className="shrink-0" style={{ color: WK.primary }} /> : null}
    </button>
  );
}

export function WangkaLocationPicker({
  open,
  value,
  onClose,
  onSelect,
}: {
  open: boolean;
  value: string;
  onClose: () => void;
  onSelect: (location: string) => void;
}) {
  const [point, setPoint] = useState<GeoPoint | null>(null);
  const [current, setCurrent] = useState<LocationPlace | null>(null);
  const [nearby, setNearby] = useState<LocationPlace[]>([]);
  const [nearbyLoading, setNearbyLoading] = useState(false);
  const [status, setStatus] = useState<"idle" | "locating" | "ready" | "error">("idle");
  const [locatingError, setLocatingError] = useState("");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<LocationPlace[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [manualOpen, setManualOpen] = useState(false);
  const [manualValue, setManualValue] = useState("");
  const requestIdRef = useRef(0);
  const utils = trpc.useUtils();

  const locate = () => {
    const requestId = ++requestIdRef.current;
    setStatus("locating");
    setLocatingError("");
    setCurrent(null);
    setPoint(null);
    setNearby([]);
    setNearbyLoading(false);
    if (!navigator.geolocation) {
      setStatus("error");
      setLocatingError("当前浏览器不支持定位，请直接用上方搜索选择地点");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        if (requestId !== requestIdRef.current) return;
        const next = { lat: position.coords.latitude, lon: position.coords.longitude };
        setPoint(next);
        setNearbyLoading(true);
        let place: LocationPlace | null = null;
        let nearbyPlaces: LocationPlace[] = [];
        try {
          const amap = await utils.location.reverse.fetch(next);
          place = amap.current ? { ...amap.current, source: "current" as const } : null;
          nearbyPlaces = amap.nearby.map((item) => ({ ...item, source: "nearby" as const }));
        } catch {
          [place, nearbyPlaces] = await Promise.all([
            fetchCurrentPlace(next),
            fetchNearbyPlaces(next),
          ]);
        }
        if (requestId !== requestIdRef.current) return;
        setCurrent(place);
        setNearby(nearbyPlaces);
        setNearbyLoading(false);
        setStatus("ready");
        if (!place) setLocatingError("没有读取到附近地点，可以用上方搜索选择");
      },
      (error) => {
        if (requestId !== requestIdRef.current) return;
        setNearby([]);
        setNearbyLoading(false);
        setStatus("error");
        setLocatingError(
          error.code === error.PERMISSION_DENIED
            ? "定位权限未开启，请在系统设置里允许定位后重试"
            : "暂时无法获取当前位置，请检查网络或定位权限",
        );
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  };

  useEffect(() => {
    if (!open) {
      requestIdRef.current += 1;
      return;
    }
    setQuery("");
    setResults([]);
    setSearchError("");
    setManualOpen(false);
    setManualValue("");
    setNearby([]);
    setNearbyLoading(false);
    locate();
    return () => {
      requestIdRef.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const keyword = query.trim();
    const rawCity = current?.detail?.split(" · ").filter(Boolean).pop() || "";
    const city = /(市|自治州|地区|盟)$/.test(rawCity) ? rawCity : "";
    if (!keyword) {
      setResults([]);
      setSearching(false);
      setSearchError("");
      return;
    }
    const controller = new AbortController();
    setSearching(true);
    setSearchError("");
    const timer = window.setTimeout(async () => {
      try {
        const amapPlaces = await utils.location.search.fetch({
          keyword,
          ...(city ? { city } : {}),
          ...(point ? { lat: point.lat, lon: point.lon } : {}),
        });
        let places = amapPlaces.map((place) => ({ ...place, source: "search" as const }));
        if (!places.length) {
          try {
            places = await fetchPhotonSearch(keyword, point, controller.signal);
          } catch {
            places = [];
          }
        }
        if (!controller.signal.aborted) setResults(places);
      } catch (error: any) {
        if (error?.name === "AbortError" || controller.signal.aborted) return;
        try {
          const places = await fetchPhotonSearch(keyword, point, controller.signal);
          if (!controller.signal.aborted) setResults(places);
        } catch {
          if (!controller.signal.aborted) setSearchError("地点搜索暂不可用，请稍后再试");
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 450);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open, point, current, utils]);

  if (!open || typeof document === "undefined") return null;

  const choose = async (place: LocationPlace) => {
    let value = place.value;
    if (place.lat != null && place.lon != null) {
      try {
        const enriched = await utils.location.reverse.fetch({ lat: place.lat, lon: place.lon });
        if (enriched.current?.value) value = enriched.current.value;
      } catch {
        // 逆地理失败时保留搜索结果里的地址。
      }
    }
    onSelect(value);
    onClose();
  };

  const chooseManual = () => {
    const next = manualValue.trim().slice(0, 120);
    if (!next) return;
    onSelect(next);
    onClose();
  };

  const nearbyPlaces = nearby.filter((place) => place.value !== current?.value);

  return createPortal(
    <div className="fixed inset-0 z-[98] flex flex-col" style={{ background: WK.paper }}>
      <header
        className="flex shrink-0 items-center justify-between px-4 pb-3"
        style={{ paddingTop: "calc(env(safe-area-inset-top) + 10px)" }}
      >
        <button
          type="button"
          onClick={onClose}
          className="grid h-9 w-9 place-items-center rounded-full"
          style={{ background: "#F4F1F2", color: WK.text }}
          aria-label="关闭地点选择"
        >
          <X size={18} />
        </button>
        <h3 className="text-[16px] font-bold" style={{ color: WK.ink }}>所在位置</h3>
        <span className="h-9 w-9" />
      </header>

      <div className="shrink-0 px-4 pb-3">
        <div className="flex h-10 items-center gap-2 rounded-[10px] px-3" style={{ background: "#F4F1F2", color: WK.muted }}>
          <Search size={16} className="shrink-0" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索地点（可加城市）"
            maxLength={60}
            className="min-w-0 flex-1 border-0 bg-transparent text-[14px] outline-none placeholder:text-[#B4969E]"
            style={{ color: WK.text }}
          />
          {searching ? (
            <Loader2 size={15} className="shrink-0 animate-spin" />
          ) : query ? (
            <button type="button" onClick={() => setQuery("")} className="shrink-0" aria-label="清空搜索">
              <X size={14} />
            </button>
          ) : null}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-[calc(env(safe-area-inset-bottom)+28px)]">
        {!query.trim() ? (
          <>
            <div className="flex items-center justify-between py-2">
              <p className="text-[11px] font-semibold" style={{ color: WK.muted }}>当前位置</p>
              <button
                type="button"
                onClick={locate}
                disabled={status === "locating"}
                className="flex items-center gap-1 text-[11px] font-medium disabled:opacity-50"
                style={{ color: WK.primary }}
              >
                <Navigation size={12} /> 重新定位
              </button>
            </div>
            {status === "locating" ? (
              <div className="flex items-center gap-2 rounded-[12px] bg-white px-3 py-4 text-[12px]" style={{ color: WK.muted }}>
                <Loader2 size={16} className="animate-spin" /> 正在获取当前位置…
              </div>
            ) : current ? (
              <PlaceRow place={current} selected={value === current.value} onClick={() => choose(current)} />
            ) : (
              <div className="rounded-[12px] bg-white px-3 py-4 text-center">
                <MapPin size={20} className="mx-auto" style={{ color: WK.subtle }} />
                <p className="mt-2 text-[12px]" style={{ color: WK.muted }}>
                  {locatingError || "没有读取到当前位置"}
                </p>
                <button
                  type="button"
                  onClick={locate}
                  className="mt-2 text-[12px] font-medium"
                  style={{ color: WK.primary }}
                >
                  重新定位
                </button>
              </div>
            )}
            {status !== "locating" && (nearbyLoading || nearbyPlaces.length) ? (
              <>
                <p className="pb-2 pt-4 text-[11px] font-semibold" style={{ color: WK.muted }}>附近地点</p>
                {nearbyLoading ? (
                  <div className="flex items-center gap-2 rounded-[12px] bg-white px-3 py-4 text-[12px]" style={{ color: WK.muted }}>
                    <Loader2 size={16} className="animate-spin" /> 正在查找附近地点…
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {nearbyPlaces.map((place) => (
                      <PlaceRow key={place.id} place={place} selected={value === place.value} onClick={() => choose(place)} />
                    ))}
                  </div>
                )}
              </>
            ) : null}
          </>
        ) : (
          <>
            <p className="py-2 text-[11px] font-semibold" style={{ color: WK.muted }}>搜索结果</p>
            {searching && !results.length ? (
              <div className="flex items-center gap-2 rounded-[12px] bg-white px-3 py-4 text-[12px]" style={{ color: WK.muted }}>
                <Loader2 size={16} className="animate-spin" /> 正在搜索地点…
              </div>
            ) : results.length ? (
              <div className="space-y-1.5">
                {results.map((place) => (
                  <PlaceRow key={place.id} place={place} selected={value === place.value} onClick={() => choose(place)} />
                ))}
              </div>
            ) : !searching ? (
              <p className="rounded-[12px] bg-white px-3 py-4 text-center text-[12px]" style={{ color: WK.muted }}>
                {searchError || "没有找到地点，换个关键词试试"}
              </p>
            ) : null}
          </>
        )}

        {manualOpen ? (
          <div className="mt-4 rounded-[14px] bg-white p-3">
            <div className="flex items-center gap-1.5 text-[12px] font-semibold" style={{ color: WK.text }}>
              <PencilLine size={14} style={{ color: WK.primary }} /> 手动填写地址
            </div>
            <input
              value={manualValue}
              onChange={(event) => setManualValue(event.target.value)}
              placeholder="例如：坤玉府 · 八里庄街道 · 北京市"
              maxLength={120}
              autoFocus
              className="mt-2 h-10 w-full rounded-[10px] border px-3 text-[13px] outline-none"
              style={{ borderColor: WK.line, background: "#FBF6F8", color: WK.text }}
            />
            <p className="mt-1.5 text-[10px] leading-relaxed" style={{ color: WK.subtle }}>
              搜索结果里的街道不准时，可以直接按“小区 · 街道 · 城市”填写。
            </p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="h-9 rounded-[10px] text-[12px] font-medium"
                style={{ background: "#F4F1F2", color: WK.muted }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={chooseManual}
                disabled={!manualValue.trim()}
                className="h-9 rounded-[10px] text-[12px] font-semibold text-white disabled:opacity-40"
                style={{ background: WK.primary }}
              >
                使用这个地址
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setManualValue(value || query.trim() || current?.value || "");
              setManualOpen(true);
            }}
            className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-[12px] bg-white py-3 text-[12px]"
            style={{ color: WK.primary }}
          >
            <PencilLine size={14} /> 地址不准？手动填写
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            onSelect("");
            onClose();
          }}
          className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-[12px] bg-white py-3 text-[13px]"
          style={{ color: WK.muted }}
        >
          <MapPin size={14} /> 不显示位置
        </button>
      </div>
    </div>,
    document.body,
  );
}
