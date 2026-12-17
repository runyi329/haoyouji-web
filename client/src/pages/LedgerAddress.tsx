import { useEffect, useRef } from "react";
import type { CSSProperties } from "react";
import { useLocation, useRoute } from "wouter";
import {
  ArrowLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  MapPin,
  Navigation,
  Phone,
} from "lucide-react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { toast } from "sonner";
import { getVenueAddress, type VenueAddressData } from "@/data/venueAddress";

const AMAP_TILE_URL =
  "https://webrd0{s}.is.autonavi.com/appmaptile?lang=zh_cn&size=1&scale=1&style=8&x={x}&y={y}&z={z}";

function pinHtml(venue: VenueAddressData) {
  return `
  <div class="venue105-pin">
    <span class="venue105-pin__pulse"></span>
    <svg class="venue105-pin__svg" viewBox="0 0 40 52" aria-hidden="true">
      <path d="M20 1.5C9.8 1.5 1.5 9.7 1.5 19.8c0 13.1 18.5 30.7 18.5 30.7s18.5-17.6 18.5-30.7C38.5 9.7 30.2 1.5 20 1.5Z" fill="${venue.theme.accent}" stroke="#FFFDF8" stroke-width="3"/>
      <circle cx="20" cy="19.8" r="6.4" fill="#FFFDF8"/>
      <circle cx="20" cy="19.8" r="2.6" fill="${venue.theme.pinDot}"/>
    </svg>
  </div>
`;
}

function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text);
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  document.body.removeChild(textarea);
  return Promise.resolve();
}

function MapCanvas({ venue }: { venue: VenueAddressData }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [venue.latitude, venue.longitude],
      zoom: venue.mapZoom,
      minZoom: 14,
      maxZoom: 19,
      zoomControl: true,
      attributionControl: true,
      scrollWheelZoom: false,
    });

    map.zoomControl.setPosition("topright");
    map.attributionControl.setPrefix(false);

    L.tileLayer(AMAP_TILE_URL, {
      subdomains: ["1", "2", "3", "4"],
      maxZoom: 19,
      maxNativeZoom: 18,
      attribution: "地图数据 © 高德地图",
    }).addTo(map);

    const icon = L.divIcon({
      className: "venue105-pin-host",
      html: pinHtml(venue),
      iconSize: [44, 56],
      iconAnchor: [22, 52],
      popupAnchor: [0, -48],
    });

    L.marker([venue.latitude, venue.longitude], {
      icon,
      title: venue.name,
      riseOnHover: true,
    })
      .addTo(map)
      .bindPopup(
        `<div style="min-width: 156px; font-family: inherit; line-height: 1.55;">
          <strong style="display:block; color:#2E1B10; font-size:13px;">${venue.name}</strong>
          <span style="display:block; margin-top:2px; color:#8B6B4F; font-size:10px;">${venue.address}</span>
        </div>`,
        { closeButton: false, offset: [0, -2] }
      );

    mapRef.current = map;
    const timer = window.setTimeout(() => map.invalidateSize(), 160);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
    };
  }, [venue]);

  return (
    <div
      ref={containerRef}
      className="venue105-map h-[330px] w-full"
      aria-label={`${venue.name}地图定位`}
    />
  );
}

export default function LedgerAddress() {
  const [, params] = useRoute("/ledger/:id/address");
  const [, setLocation] = useLocation();
  const ledgerId = params?.id ? Number(params.id) : 0;
  const venue = getVenueAddress(ledgerId);

  useEffect(() => {
    if (!venue) return;
    const previousTitle = document.title;
    document.title = `门店地址 · ${venue.name}`;
    return () => {
      document.title = previousTitle;
    };
  }, [venue]);

  const handleCopy = async () => {
    if (!venue) return;
    try {
      await copyText(venue.address);
      toast.success("门店地址已复制");
    } catch {
      toast.error("复制失败，请长按地址手动复制");
    }
  };

  if (!venue) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F6F1E8] px-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#FFEBEE] text-[#B71C1C]">
          <MapPin className="h-7 w-7" strokeWidth={1.5} />
        </div>
        <h1 className="mt-4 text-lg font-bold text-[#2E1B10]">该账本暂无门店地址</h1>
        <p className="mt-1 text-xs leading-6 text-[#8B6B4F]">门店地址页目前仅对已配置门店资料的账本开放。</p>
        <button
          type="button"
          onClick={() => setLocation(`/ledger/${ledgerId || ""}`)}
          className="mt-6 rounded-full bg-[#B71C1C] px-6 py-2.5 text-sm font-semibold text-white shadow-sm active:scale-[0.98]"
        >
          返回账本
        </button>
      </div>
    );
  }

  const themeVars = {
    "--v-accent": venue.theme.accent,
    "--v-accent-soft": venue.theme.accentSoft,
    "--v-bg": venue.theme.bg,
    "--v-pin-pulse": venue.theme.pinPulse,
  } as CSSProperties;

  return (
    <div
      className="min-h-screen bg-[var(--v-bg)] pb-[calc(24px+env(safe-area-inset-bottom))]"
      style={themeVars}
    >
      <header
        className="sticky top-0 z-30 border-b border-[#EADFCF] bg-[#FFFDF8]/95 backdrop-blur-md"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="mx-auto flex max-w-[620px] items-center gap-2.5 px-3 py-2.5">
          <button
            type="button"
            onClick={() => setLocation(`/ledger/${ledgerId}`)}
            className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[#F5EDE1] text-[#6B4A2D] active:scale-95"
            aria-label="返回账本"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-[17px] font-bold text-[#2E1B10]">门店地址</h1>
              <span className="flex-shrink-0 rounded-full bg-[var(--v-accent-soft)] px-2 py-0.5 text-[9px] font-semibold text-[var(--v-accent)]">
                {venue.ledgerId}
              </span>
            </div>
            <p className="mt-0.5 truncate text-[10px] text-[#9B8064]">到店导航 · 一键打开高德地图</p>
          </div>
          <a
            href={venue.amapMarkerUrl}
            target="_blank"
            rel="noreferrer"
            className="flex flex-shrink-0 items-center gap-1 rounded-full border border-[#E4CFB1] bg-white px-2.5 py-1.5 text-[10px] font-semibold text-[#8A5A2B] active:scale-95"
          >
            高德
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-[620px] px-3 pt-3">
        <section className="overflow-hidden rounded-[26px] border border-[#EADFCF] bg-white shadow-[0_8px_28px_rgba(105,66,32,0.08)]">
          <div
            className="relative overflow-hidden bg-[#2E1B10]"
            style={{ aspectRatio: venue.theme.coverAspect ?? "16 / 9" }}
          >
            <img
              src={venue.coverImage}
              alt={`${venue.name}门店环境`}
              className="h-full w-full object-cover object-center"
            />
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(to top, ${venue.theme.coverGradient}, ${venue.theme.coverGradientMid}, rgba(0,0,0,0.05))`,
              }}
            />
            <span className="absolute left-3 top-3 rounded-full border border-white/25 bg-black/30 px-2.5 py-1 text-[9px] font-medium tracking-[0.14em] text-white backdrop-blur-sm">
              门店外观
            </span>
            <div className="absolute inset-x-0 bottom-0 px-4 pb-4 pt-10 text-white">
              <p className="text-[9px] font-medium tracking-[0.24em] text-[#F0D7A6]">VENUE · {venue.ledgerId}</p>
              <div className="mt-1 flex items-end justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-[24px] font-bold leading-tight tracking-wide">{venue.name}</h2>
                  <p className="mt-1 text-[11px] text-white/80">{venue.subtitle}</p>
                </div>
                <span
                  className="flex-shrink-0 rounded-full border border-[#E8C98E]/50 px-2.5 py-1 text-[9px] font-semibold backdrop-blur-sm"
                  style={{ backgroundColor: venue.theme.badgeBg, color: venue.theme.badgeFg }}
                >
                  {venue.badge}
                </span>
              </div>
            </div>
          </div>

          <div className="px-4 pb-4 pt-3.5">
            <div className="flex items-start gap-2.5">
              <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-[var(--v-accent-soft)] text-[var(--v-accent)]">
                <MapPin className="h-4 w-4" strokeWidth={1.9} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-semibold tracking-[0.18em] text-[#B98952]">ADDRESS</p>
                <p className="mt-0.5 text-[15px] font-semibold leading-6 text-[#2E1B10]">{venue.address}</p>
                <p className="mt-0.5 text-[10px] text-[#9B8064]">{venue.navHint}</p>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <a
                href={venue.amapNavigationUrl}
                target="_blank"
                rel="noreferrer"
                className="flex items-center justify-center gap-1.5 rounded-xl bg-[var(--v-accent)] px-3 py-2.5 text-[12px] font-semibold text-white shadow-sm active:scale-[0.98]"
              >
                <Navigation className="h-4 w-4" strokeWidth={2} />
                高德导航
              </a>
              <button
                type="button"
                onClick={handleCopy}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-[#E4CFB1] bg-[#FFF9F0] px-3 py-2.5 text-[12px] font-semibold text-[#8A5A2B] active:scale-[0.98]"
              >
                <Copy className="h-4 w-4" strokeWidth={1.9} />
                复制地址
              </button>
            </div>
          </div>
        </section>

        <section className="mt-3 overflow-hidden rounded-[26px] border border-[#EADFCF] bg-white shadow-[0_8px_28px_rgba(105,66,32,0.07)]">
          <div className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--v-accent)]" />
                <h3 className="text-[13px] font-bold text-[#2E1B10]">地图定位</h3>
              </div>
              <p className="mt-0.5 text-[10px] text-[#9B8064]">可拖动、缩放地图查看门店周边</p>
            </div>
            <a
              href={venue.amapMarkerUrl}
              target="_blank"
              rel="noreferrer"
              className="flex flex-shrink-0 items-center gap-1 text-[10px] font-semibold text-[#B98952]"
            >
              在高德打开
              <ChevronRight className="h-3.5 w-3.5" />
            </a>
          </div>
          <div className="relative border-t border-[#F1E7D9]">
            <MapCanvas venue={venue} />
            <span className="pointer-events-none absolute bottom-2 left-2 z-[500] rounded-md border border-[#EADFCF] bg-[#FFFDF8]/90 px-2 py-1 text-[9px] font-medium text-[#8B6B4F] shadow-sm backdrop-blur-sm">
              高德地图 · 门店定位
            </span>
          </div>
        </section>

        {venue.phone && venue.phoneDisplay && (
          <section className="mt-3 overflow-hidden rounded-[26px] border border-[#EADFCF] bg-white shadow-[0_8px_28px_rgba(105,66,32,0.07)]">
            <a
              href={`tel:${venue.phone}`}
              className="flex items-center gap-3 px-4 py-3.5 active:bg-[#FFF9F0]"
            >
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-2xl bg-[#FFF3E0] text-[#B98952]">
                <Phone className="h-[18px] w-[18px]" strokeWidth={1.8} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[9px] font-semibold tracking-[0.16em] text-[#B98952]">{venue.phoneLabel ?? "联系电话"}</p>
                <p className="mt-0.5 text-[15px] font-bold tabular-nums tracking-wide text-[#2E1B10]">
                  {venue.phoneDisplay}
                </p>
              </div>
              <span className="flex flex-shrink-0 items-center gap-1 rounded-full bg-[var(--v-accent-soft)] px-2.5 py-1 text-[10px] font-semibold text-[var(--v-accent)]">
                拨打电话
                <ChevronRight className="h-3 w-3" />
              </span>
            </a>
          </section>
        )}

        <p className="mt-4 text-center text-[9px] leading-5 text-[#B29B82]">
          {venue.ledgerId} 号账本专属门店页
          <span className="mx-1.5 text-[#D9C7AE]">·</span>
          {venue.footerNote}
        </p>
      </main>

      <style>{`
        .venue105-map {
          background: var(--v-bg, #F6F1E8);
          font-family: inherit;
        }
        .venue105-map .leaflet-control-zoom {
          margin: 10px !important;
          overflow: hidden;
          border: 1px solid rgba(234, 223, 207, 0.95) !important;
          border-radius: 12px !important;
          box-shadow: 0 4px 14px rgba(105, 66, 32, 0.14) !important;
        }
        .venue105-map .leaflet-control-zoom a {
          width: 32px !important;
          height: 32px !important;
          line-height: 32px !important;
          border: 0 !important;
          border-bottom: 1px solid #F1E7D9 !important;
          background: rgba(255, 253, 248, 0.96) !important;
          color: #6B4A2D !important;
          font-size: 17px !important;
          font-weight: 500 !important;
        }
        .venue105-map .leaflet-control-zoom a:last-child {
          border-bottom: 0 !important;
        }
        .venue105-map .leaflet-control-attribution {
          margin: 0 !important;
          border-radius: 6px 0 0 0;
          background: rgba(255, 253, 248, 0.82) !important;
          color: #9B8064 !important;
          font-size: 8px !important;
        }
        .venue105-map .leaflet-control-attribution a {
          color: #8A5A2B !important;
        }
        .venue105-pin-host {
          background: transparent !important;
          border: 0 !important;
        }
        .venue105-pin {
          position: relative;
          width: 44px;
          height: 56px;
          filter: drop-shadow(0 6px 6px rgba(60, 20, 10, 0.24));
        }
        .venue105-pin__svg {
          position: relative;
          z-index: 2;
          display: block;
          width: 44px;
          height: 56px;
        }
        .venue105-pin__pulse {
          position: absolute;
          left: 50%;
          bottom: 0;
          z-index: 1;
          width: 24px;
          height: 10px;
          transform: translateX(-50%);
          border-radius: 999px;
          background: var(--v-pin-pulse, rgba(183, 28, 28, 0.24));
          animation: venue105Pulse 2.4s ease-out infinite;
        }
        @keyframes venue105Pulse {
          0%, 100% { transform: translateX(-50%) scale(0.72); opacity: 0.35; }
          50% { transform: translateX(-50%) scale(1.35); opacity: 0.08; }
        }
        .venue105-map .leaflet-popup-content-wrapper {
          border: 1px solid #EADFCF;
          border-radius: 14px;
          box-shadow: 0 8px 22px rgba(60, 30, 10, 0.16);
        }
        .venue105-map .leaflet-popup-content {
          margin: 10px 12px;
        }
        .venue105-map .leaflet-popup-tip {
          box-shadow: none;
        }
      `}</style>
    </div>
  );
}
