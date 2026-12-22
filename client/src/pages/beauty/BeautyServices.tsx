/**
 * 奢贝美容院 - 服务项目
 * 路径: /beauty/services
 */
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Link, useLocation, useSearch } from "wouter";
import { ChevronRight, Clock } from "lucide-react";
import {
  BEAUTY_UI,
  BeautySection,
  BeautyShopTopBar,
  beautyCny,
} from "./beauty-shop-ui";

const SERVICE_TIPS = [
  "所有项目均由专业美容师操作，安全有保障",
  "首次体验可享受新客专属优惠",
  "充值会员卡可享受更多折扣",
  "预约后请准时到店，如需改约请提前联系",
];

export default function BeautyServices() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const search = useSearch();
  const source = new URLSearchParams(search).get("from");
  const backHref =
    source && (source === "/beauty" || source.startsWith("/beauty/"))
      ? source
      : "/beauty/booking";
  const { data: services, isLoading } = trpc.beauty.service.list.useQuery();

  return (
    <div
      className="min-h-screen pb-10"
      style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}
    >
      <BeautyShopTopBar
        title="服务项目"
        subtitle="SERVICES"
        onBack={() => navigate(backHref)}
        right={
          user?.username ? (
            <span
              className="max-w-24 truncate pr-2 text-[10px]"
              style={{ color: BEAUTY_UI.faint }}
            >
              {user.username}
            </span>
          ) : undefined
        }
      />

      <div className="mx-auto max-w-lg px-3 pt-3">
        {isLoading ? (
          <div
            className="border py-16 text-center text-[13px]"
            style={{
              background: BEAUTY_UI.surface,
              borderColor: BEAUTY_UI.line,
              color: BEAUTY_UI.faint,
            }}
          >
            加载中...
          </div>
        ) : !services || services.length === 0 ? (
          <div
            className="border py-16 text-center text-[13px]"
            style={{
              background: BEAUTY_UI.surface,
              borderColor: BEAUTY_UI.line,
              color: BEAUTY_UI.faint,
            }}
          >
            暂无项目
          </div>
        ) : (
          <div
            className="border"
            style={{
              background: BEAUTY_UI.surface,
              borderColor: BEAUTY_UI.line,
            }}
          >
            {services.map((s, index) => (
              <Link key={s.id} href={`/beauty/booking?service=${s.id}`}>
                <div
                  className="px-4 py-4 active:bg-black/5"
                  style={
                    index < services.length - 1
                      ? { borderBottom: `1px solid ${BEAUTY_UI.line}` }
                      : undefined
                  }
                >
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3
                          className="text-[14px] font-semibold"
                          style={{ color: BEAUTY_UI.ink }}
                        >
                          {s.name}
                        </h3>
                        <ChevronRight
                          className="mt-0.5 h-4 w-4 shrink-0"
                          strokeWidth={1.4}
                          style={{ color: BEAUTY_UI.faint }}
                        />
                      </div>
                      {s.description && (
                        <p
                          className="mt-1 line-clamp-2 text-[12px] leading-relaxed"
                          style={{ color: BEAUTY_UI.sub }}
                        >
                          {s.description}
                        </p>
                      )}
                      <div className="mt-3 flex items-center justify-between gap-2">
                        <div className="flex flex-wrap items-baseline gap-2">
                          <span
                            className="text-[15px] font-semibold"
                            style={{ color: BEAUTY_UI.accent }}
                          >
                            {beautyCny(s.price)}
                          </span>
                          {s.originalPrice && s.originalPrice > s.price && (
                            <span
                              className="text-[11px] line-through"
                              style={{ color: BEAUTY_UI.faint }}
                            >
                              {beautyCny(s.originalPrice)}
                            </span>
                          )}
                        </div>
                        <div
                          className="flex shrink-0 items-center gap-1 text-[11px]"
                          style={{ color: BEAUTY_UI.faint }}
                        >
                          <Clock className="h-3 w-3" strokeWidth={1.4} />
                          {s.duration}分钟
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}

        <BeautySection title="温馨提示">
          <div className="divide-y" style={{ borderColor: BEAUTY_UI.line }}>
            {SERVICE_TIPS.map(tip => (
              <div
                key={tip}
                className="flex items-start gap-2.5 py-2.5 text-[12px] leading-relaxed"
                style={{ color: BEAUTY_UI.sub, borderColor: BEAUTY_UI.line }}
              >
                <span
                  className="mt-2 h-px w-2.5 shrink-0"
                  style={{ background: BEAUTY_UI.ink }}
                />
                <p>{tip}</p>
              </div>
            ))}
          </div>
        </BeautySection>
      </div>
    </div>
  );
}
