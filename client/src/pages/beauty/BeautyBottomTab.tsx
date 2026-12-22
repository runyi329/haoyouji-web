/**
 * 奢贝美容院 - 底部主导航
 * 首页 / 预约 / 素材 / 商城 / 我的，与商城、我的页面同一套暖白底、细线、酒红激活色。
 */
import { Link, useLocation } from "wouter";
import { CalendarDays, Home, Images, ShoppingBag, User } from "lucide-react";
import { BEAUTY_UI } from "./beauty-shop-ui";

const TABS = [
  { label: "首页", href: "/beauty", icon: Home },
  { label: "预约", href: "/beauty/booking", icon: CalendarDays },
  { label: "素材", href: "/beauty/material", icon: Images },
  { label: "商城", href: "/beauty/shop", icon: ShoppingBag },
  { label: "我的", href: "/beauty/profile", icon: User },
];

export default function BeautyBottomTab() {
  const [location] = useLocation();
  const isActive = (href: string) => (href === "/beauty" ? location === "/beauty" : location.startsWith(href));

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t"
      style={{
        background: "rgba(247,245,242,0.96)",
        borderColor: BEAUTY_UI.line,
        backdropFilter: "blur(14px)",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
      }}
    >
      <div className="mx-auto flex h-[54px] max-w-lg">
        {TABS.map((tab) => {
          const active = isActive(tab.href);
          const Icon = tab.icon;
          return (
            <Link key={tab.href} href={tab.href} className="flex flex-1">
              <button
                type="button"
                className="relative flex w-full flex-col items-center justify-center gap-[3px]"
                style={{ color: active ? BEAUTY_UI.accent : BEAUTY_UI.faint }}
                aria-current={active ? "page" : undefined}
              >
                {active ? (
                  <span className="absolute inset-x-[30%] top-0 h-[2px]" style={{ background: BEAUTY_UI.accent }} />
                ) : null}
                <Icon className="h-[19px] w-[19px]" strokeWidth={1.5} />
                <span className="text-[10px] leading-none" style={{ fontWeight: active ? 600 : 500 }}>{tab.label}</span>
              </button>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
