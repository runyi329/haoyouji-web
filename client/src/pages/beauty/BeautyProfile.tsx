/**
 * 奢贝美容院 - 我的
 * 路径: /beauty/profile
 * 与商城、订单、钱包同一套视觉：暖白底、近黑文字、酒红只用于价格与主按钮。
 * 钱包复用全局钱包（/beauty/wallet，奢贝主题），资金、充值、提现、流水与米伴、旺咔、安利同一账户。
 */
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import type { ReactNode } from "react";
import {
  Bot, CalendarDays, ChevronLeft, ChevronRight, ClipboardList, Heart, Settings, ShieldCheck, Sparkles, Users,
} from "lucide-react";
import { BEAUTY_UI, beautyCny } from "./beauty-shop-ui";

const ORDER_SHORTCUTS = [
  { key: "paid", label: "待发货" },
  { key: "refund_requested", label: "撤销申请" },
  { key: "shipped", label: "已发货" },
  { key: "completed", label: "已完成" },
];

function MenuRow({
  icon,
  label,
  hint,
  onClick,
  trailing,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  onClick: () => void;
  trailing?: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 border-b px-4 py-3.5 text-left last:border-b-0 active:bg-black/[0.02]"
      style={{ borderColor: BEAUTY_UI.line }}
    >
      <span className="grid h-9 w-9 shrink-0 place-items-center" style={{ background: "#F4F1EC", color: BEAUTY_UI.ink }}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold" style={{ color: BEAUTY_UI.ink }}>{label}</span>
        {hint ? <span className="mt-0.5 block truncate text-[11px]" style={{ color: BEAUTY_UI.sub }}>{hint}</span> : null}
      </span>
      {trailing}
      <ChevronRight size={16} strokeWidth={1.4} style={{ color: BEAUTY_UI.faint }} />
    </button>
  );
}

export default function BeautyProfile() {
  const [, setLocation] = useLocation();
  const { user } = useAuth();
  const cnyBalance = trpc.recharge.getCnyBalance.useQuery(undefined, { retry: 1 });
  const usdtBalance = trpc.recharge.getUsdtBalanceSummary.useQuery(undefined, { retry: 1 });
  const ordersQuery = trpc.beauty.shop.order.myOrders.useQuery(undefined, { enabled: Boolean(user) });
  const managerProbe = trpc.beauty.shop.admin.products.useQuery(undefined, {
    enabled: Boolean(user),
    retry: false,
    refetchOnWindowFocus: false,
  });
  const isManager = Boolean(managerProbe.data);
  const pointsQuery = trpc.beauty.points.getMyBalance.useQuery(undefined, { refetchOnMount: "always" });
  const canManageQuery = trpc.beauty.points.canManage.useQuery(undefined, { refetchOnMount: "always" });
  const clientsQuery = trpc.beauty.points.getMyClients.useQuery(undefined, { refetchOnMount: "always" });
  const isStoreOwner = user?.username === "liulifan";
  const canManagePoints = Boolean(canManageQuery.data?.canManage) || isStoreOwner;

  const cny = Number(cnyBalance.data || 0);
  const usdt = Number(usdtBalance.data?.total || 0);
  const orders = ordersQuery.data ?? [];
  const orderCounts = orders.reduce<Record<string, number>>((map, order) => {
    map[order.status] = (map[order.status] || 0) + 1;
    return map;
  }, {});
  const displayName = user?.name || user?.username || "奢贝会员";
  const avatar = String(user?.avatar || "");

  return (
    <div className="min-h-screen pb-10" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <div className="mx-auto max-w-lg">
        {/* 顶部返回：首页即商城，我的从首页右上角头像进入 */}
        <div className="sticky top-0 z-30 border-b" style={{ background: "rgba(247,245,242,0.94)", borderColor: BEAUTY_UI.line, backdropFilter: "blur(14px)" }}>
          <div className="mx-auto flex h-12 max-w-lg items-center gap-1 px-2">
            <button
              type="button"
              onClick={() => setLocation("/beauty")}
              aria-label="返回首页"
              className="flex h-9 items-center gap-0.5 pl-1 pr-2 text-[13px] active:opacity-60"
              style={{ color: BEAUTY_UI.sub }}
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.5} />首页
            </button>
            <span className="text-[14px] font-semibold" style={{ color: BEAUTY_UI.ink }}>我的</span>
          </div>
        </div>

        {/* 账户区 */}
        <section className="px-4 pb-4 pt-3">
          <div className="flex items-center gap-3">
            <div className="h-14 w-14 shrink-0 overflow-hidden rounded-full border-2" style={{ background: "#E9E3DB", borderColor: BEAUTY_UI.rose }}>
              {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : (
                <span className="grid h-full w-full place-items-center text-[20px] font-semibold" style={{ color: BEAUTY_UI.sub }}>
                  {displayName.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[17px] font-semibold tracking-wide">{displayName}</span>
                {isStoreOwner ? (
                  <span className="inline-flex shrink-0 items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-medium" style={{ background: BEAUTY_UI.accentSoft, color: BEAUTY_UI.accent }}>
                    <ShieldCheck size={10} /> 门店
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-[11px]" style={{ color: canManagePoints ? BEAUTY_UI.rose : BEAUTY_UI.sub }}>
                {canManagePoints ? `奢贝积分 ${pointsQuery.data?.balance ?? 0}` : "奢贝美容院 · 会员"}
              </p>
            </div>
            {isStoreOwner ? (
              <button
                type="button"
                aria-label="商户设置"
                onClick={() => setLocation("/beauty/settings")}
                className="flex h-9 w-9 items-center justify-center active:opacity-70"
                style={{ color: BEAUTY_UI.sub }}
              >
                <Settings size={18} strokeWidth={1.3} />
              </button>
            ) : null}
          </div>

          {/* 钱包 */}
          <button
            type="button"
            onClick={() => setLocation("/beauty/wallet?from=beauty")}
            className="mt-5 block w-full overflow-hidden text-left active:opacity-95"
            style={{ background: "linear-gradient(135deg, #3A0F1E 0%, #5E1129 55%, #7A1834 100%)", color: "#FFFFFF" }}
          >
            <div className="flex items-center justify-between px-4 pt-3.5 text-[12px] text-white/70">
              <span className="tracking-wide">奢贝钱包</span>
              <span className="flex items-center gap-0.5">充值 · 提现 · 明细 <ChevronRight size={13} /></span>
            </div>
            <div className="grid grid-cols-2 gap-3 px-4 pb-4 pt-3">
              <div>
                <p className="text-[10px] text-white/55">人民币余额</p>
                <p className="mt-1 truncate text-[19px] font-semibold tracking-tight">{beautyCny(cny)}</p>
              </div>
              <div>
                <p className="text-[10px] text-white/55">数字币余额（USDT）</p>
                <p className="mt-1 truncate text-[19px] font-semibold tracking-tight">{usdt.toLocaleString("zh-CN", { maximumFractionDigits: 2 })}</p>
              </div>
            </div>
            <div className="h-[3px]" style={{ background: `linear-gradient(90deg, #5E1129, ${BEAUTY_UI.rose} 50%, #5E1129)` }} />
          </button>
        </section>

        {/* 我的订单 */}
        <section className="bg-white">
          <button type="button" onClick={() => setLocation("/beauty/orders")} className="flex w-full items-center justify-between border-b px-4 py-3.5" style={{ borderColor: BEAUTY_UI.line }}>
            <span className="flex items-center gap-2 text-[14px] font-semibold">
              <ClipboardList size={16} strokeWidth={1.4} /> 我的订单
            </span>
            <span className="flex items-center text-[12px]" style={{ color: BEAUTY_UI.faint }}>全部订单 <ChevronRight size={14} /></span>
          </button>
          <div className="grid grid-cols-4">
            {ORDER_SHORTCUTS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setLocation(`/beauty/orders?status=${item.key}`)}
                className="relative flex flex-col items-center gap-1.5 py-4 active:opacity-70"
              >
                <span className="relative">
                  <PackageGlyph status={item.key} />
                  {orderCounts[item.key] ? (
                    <span className="absolute -right-2 -top-1.5 min-w-[15px] px-1 text-center text-[10px] font-semibold leading-[15px] text-white" style={{ background: BEAUTY_UI.accent }}>
                      {orderCounts[item.key]}
                    </span>
                  ) : null}
                </span>
                <span className="text-[11px]" style={{ color: BEAUTY_UI.sub }}>{item.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* 服务与收藏 */}
        <section className="mt-3 bg-white">
          <MenuRow icon={<CalendarDays size={17} strokeWidth={1.4} />} label="我的预约" hint="查看护理预约与到店记录" onClick={() => setLocation("/beauty/appointments")} />
          <MenuRow icon={<Heart size={17} strokeWidth={1.4} />} label="我的收藏" hint="收藏的商品与医美项目" onClick={() => setLocation("/beauty/favorites")} />
          {isManager ? (
            <MenuRow
              icon={<Sparkles size={17} strokeWidth={1.4} />}
              label="门店管理"
              hint="商品上架、库存、订单发货与撤销"
              onClick={() => setLocation("/beauty/admin")}
              trailing={orderCounts.refund_requested ? (
                <span className="px-1.5 py-0.5 text-[10px] font-medium" style={{ background: BEAUTY_UI.accentSoft, color: BEAUTY_UI.accent }}>
                  {orderCounts.refund_requested} 个申请
                </span>
              ) : undefined}
            />
          ) : null}
        </section>

        {/* 门店与客户 */}
        {canManagePoints ? (
          <section className="mt-3 bg-white">
            <MenuRow icon={<Users size={17} strokeWidth={1.4} />} label="我的客户" hint={`积分管理 · ${clientsQuery.data?.length ?? 0} 位客户`} onClick={() => setLocation("/beauty/clients")} />
            {isStoreOwner ? (
              <MenuRow icon={<Bot size={17} strokeWidth={1.4} />} label="数字分身管理" onClick={() => setLocation("/p/proj_liulifan")} />
            ) : null}
          </section>
        ) : null}

        <p className="mt-5 text-center text-[10px]" style={{ color: BEAUTY_UI.faint }}>奢贝美容院</p>
      </div>
    </div>
  );
}

function PackageGlyph({ status }: { status: string }) {
  const color = status === "refund_requested" ? BEAUTY_UI.gold : BEAUTY_UI.ink;
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke={color} strokeWidth={1.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {status === "paid" ? (
        <>
          <path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" />
          <path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" />
        </>
      ) : status === "refund_requested" ? (
        <>
          <path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" />
          <path d="M14.6 10.4a2.6 2.6 0 1 0-.5 4.2M14.6 8.8v1.6h-1.6" />
        </>
      ) : status === "shipped" ? (
        <>
          <path d="M2.5 6.5h10.5v9.5H2.5zM13 9.5h4.2L20.5 13v3h-7.5" />
          <circle cx="6.2" cy="17.6" r="1.7" />
          <circle cx="16.8" cy="17.6" r="1.7" />
        </>
      ) : (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="m8.4 12.2 2.4 2.4 4.8-4.8" />
        </>
      )}
    </svg>
  );
}
