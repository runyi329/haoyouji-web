// @ts-nocheck
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { mtrpc, cosImg } from "./mibanTrpc";
import { trpc } from "@/lib/trpc";
import {
  Boxes,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  ExternalLink,
  Package,
  Search,
  Store,
  Truck,
  Wallet,
  X,
} from "lucide-react";
import { MibanStoreAccountCard } from "./MibanStoreAccountCard";

const STATUS_OPTIONS = [
  { key: "all", label: "全部" },
  { key: "pending", label: "待处理" },
  { key: "confirmed", label: "已确认" },
  { key: "packing", label: "配货中" },
  { key: "shipped", label: "已发货" },
  { key: "delivered", label: "已完成" },
  { key: "cancelled", label: "已取消" },
];

const STATUS_META: Record<string, { label: string; className: string; dot: string }> = {
  pending: { label: "待处理", className: "bg-amber-50 text-amber-700", dot: "bg-amber-500" },
  confirmed: { label: "已确认", className: "bg-blue-50 text-blue-700", dot: "bg-blue-500" },
  packing: { label: "配货中", className: "bg-violet-50 text-violet-700", dot: "bg-violet-500" },
  shipped: { label: "已发货", className: "bg-emerald-50 text-emerald-700", dot: "bg-emerald-500" },
  delivered: { label: "已完成", className: "bg-gray-100 text-gray-600", dot: "bg-gray-400" },
  cancelled: { label: "已取消", className: "bg-gray-100 text-gray-400", dot: "bg-gray-300" },
};

const SOURCE_STATUS_LABEL: Record<string, string> = {
  pending: "待处理",
  confirmed: "已确认",
  packing: "配货中",
  shipped: "已发货",
  delivered: "已完成",
  cancelled: "已取消",
  pending_payment: "待付款",
  proof_submitted: "待确认收款",
  paid: "待发货",
  completed: "已完成",
};

const STORE_META: Record<string, { short: string; badge: string; accent: string }> = {
  miban: { short: "米伴精选", badge: "bg-orange-50 text-orange-700", accent: "#C2703D" },
  wangka: { short: "旺咔宠物", badge: "bg-pink-50 text-pink-700", accent: "#B83367" },
  beauty: { short: "奢贝美容院", badge: "bg-rose-50 text-rose-800", accent: "#8A1C3B" },
};
const STORE_LOGOS: Record<string, string> = {
  miban: "/icons/versions/miban-96.webp",
  wangka: "/icons/versions/wangka-96.webp",
};
const ProductImageContext = createContext<Record<string, string>>({});

function money(value: unknown): string {
  return `¥${Number(value || 0).toFixed(2)}`;
}

function itemName(item: any): string {
  return String(item?.name || item?.productName || item?.recipeName || item?.title || "商品");
}

function itemQty(item: any): number {
  return Math.max(1, Number(item?.qty ?? item?.quantity ?? item?.quantityPerOrder ?? 1) || 1);
}

function itemSubtotal(item: any): number {
  const direct = Number(item?.subtotalCny ?? item?.lineTotalCny ?? NaN);
  if (Number.isFinite(direct)) return direct;
  const price = Number(item?.priceCny ?? item?.unitPriceCny ?? 0) || 0;
  return price * itemQty(item);
}

function itemImage(item: any): string {
  return String(item?.imageUrl || item?.productImg || item?.image || "");
}

function sourceStatusLabel(order: any): string {
  return SOURCE_STATUS_LABEL[order?.sourceStatus] || order?.sourceStatus || "";
}

function storeMeta(storeKey: string) {
  return STORE_META[storeKey] || { short: storeKey || "门店", badge: "bg-gray-100 text-gray-600", accent: "#6B7280" };
}

function StatusPill({ status }: { status: string }) {
  const meta = STATUS_META[status] || { label: status || "未知", className: "bg-gray-100 text-gray-500", dot: "bg-gray-300" };
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.className}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
}

function StoreBadge({ storeKey, storeName }: { storeKey: string; storeName?: string }) {
  const meta = storeMeta(storeKey);
  return (
    <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-bold ${meta.badge}`}>
      {STORE_LOGOS[storeKey] ? (
        <img src={STORE_LOGOS[storeKey]} alt="" aria-hidden="true" loading="lazy" decoding="async" className="h-3 w-3 shrink-0 rounded-[3px] object-cover" />
      ) : (
        <Store className="h-2.5 w-2.5" />
      )}
      {storeName || meta.short}
    </span>
  );
}

function OrderItems({ items, size = "md" }: { items: any[]; size?: "sm" | "md" }) {
  const productImages = useContext(ProductImageContext);
  if (!items.length) {
    return (
      <span className={`grid place-items-center rounded-xl bg-gray-50 ${size === "sm" ? "h-9 w-9" : "h-11 w-11"}`}>
        <Package className="h-4 w-4 text-gray-300" />
      </span>
    );
  }
  return (
    <div className="flex shrink-0 -space-x-2">
      {items.slice(0, 3).map((item, index) => {
        const image = itemImage(item) || productImages[String(item?.productKey || "")] || "";
        return image ? (
          <img
            key={`${item?.id || item?.productKey || index}`}
            src={cosImg(image, 60)}
            alt={itemName(item)}
            className={`${size === "sm" ? "h-9 w-9" : "h-11 w-11"} rounded-xl border-2 border-white bg-white object-cover`}
          />
        ) : (
          <span key={`${item?.id || item?.productKey || index}`} className={`grid ${size === "sm" ? "h-9 w-9" : "h-11 w-11"} place-items-center rounded-xl border-2 border-white bg-gray-50`}>
            <Package className="h-4 w-4 text-gray-300" />
          </span>
        );
      })}
    </div>
  );
}

function OrderCard({ order, onOpen }: { order: any; onOpen: (order: any) => void }) {
  const items: any[] = Array.isArray(order.items) ? order.items : [];
  const names = items.map(itemName).join("、");
  const totalQty = items.reduce((sum, item) => sum + itemQty(item), 0) || Number(order.itemCount || 0);
  const store = storeMeta(order.storeKey);
  return (
    <button
      type="button"
      onClick={() => onOpen(order)}
      className="w-full rounded-2xl bg-white p-4 text-left transition active:bg-gray-50"
      style={{ borderLeft: `3px solid ${store.accent}` }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <StoreBadge storeKey={order.storeKey} storeName={order.storeName} />
          <span className="truncate font-mono text-[11px] font-semibold text-gray-800">{order.globalOrderNo}</span>
        </span>
        <StatusPill status={order.status} />
      </div>
      <div className="mt-2 flex items-start gap-2.5">
        <OrderItems items={items} />
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-[11px] font-semibold leading-4 text-gray-800">{names || "订单商品"}</div>
          <div className="mt-1 truncate text-[10px] text-gray-500">
            {order.receiverName || "未填写收货人"} · {order.receiverPhone || "无手机号"}
          </div>
          <div className="mt-0.5 line-clamp-1 text-[9px] text-gray-400">{order.receiverAddress || "暂无收货地址"}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[14px] font-bold" style={{ color: store.accent }}>{money(order.totalCny)}</div>
          <div className="mt-1 text-[9px] text-gray-400">{totalQty} 件</div>
        </div>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-[9px] text-gray-400">
        <span className="flex min-w-0 items-center gap-1.5">
          <Clock3 className="h-2.5 w-2.5 shrink-0" />
          <span className="truncate">{order.createdAt}</span>
          {order.legacyOrderNo ? <span className="truncate">原单 {order.legacyOrderNo}</span> : null}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {order.walletDeductCny > 0 ? (
            <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-600">钱包 {money(order.walletDeductCny)}</span>
          ) : null}
          <span className="flex items-center gap-0.5 font-semibold text-gray-500">详情 <ChevronRight className="h-2.5 w-2.5" /></span>
        </span>
      </div>
    </button>
  );
}

function DetailRow({ label, value }: { label: string; value: any }) {
  if (value == null || value === "") return null;
  return (
    <div className="flex items-start justify-between gap-3 py-1.5 text-[11px]">
      <span className="shrink-0 text-gray-400">{label}</span>
      <span className="min-w-0 text-right font-medium text-gray-700">{value}</span>
    </div>
  );
}

function OrderDetailSheet({ orderId, onClose }: { orderId: number; onClose: () => void }) {
  const { data, isLoading, isError, error, refetch } = mtrpc.commerce.orderDetail.useQuery(
    { id: orderId },
    { enabled: orderId > 0, retry: 1 }
  );
  const detail = data?.order;
  const events: any[] = Array.isArray(data?.events) ? data.events : [];
  const payments: any[] = Array.isArray(data?.payments) ? data.payments : [];
  const reservations: any[] = Array.isArray(data?.reservations) ? data.reservations : [];
  const allocations: any[] = Array.isArray(data?.allocations) ? data.allocations : [];
  const store = storeMeta(detail?.storeKey || "");
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/35" onClick={onClose}>
      <div
        className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-[#F7F5F2] pb-8"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white/95 px-4 py-3 backdrop-blur">
          <div>
            <h3 className="text-[14px] font-bold text-gray-900">订单详情</h3>
            <p className="mt-0.5 font-mono text-[10px] text-gray-400">{detail?.globalOrderNo || "读取中"}</p>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full bg-gray-100 text-gray-500">
            <X className="h-4 w-4" />
          </button>
        </div>

        {isLoading ? <div className="p-10 text-center text-xs text-gray-400">正在读取订单…</div> : null}
        {isError ? (
          <div className="p-4">
            <p className="rounded-xl bg-red-50 px-3 py-2 text-[11px] text-red-600">{error?.message || "订单读取失败"}</p>
            <button type="button" onClick={() => void refetch()} className="mt-2 rounded-lg bg-white px-3 py-1.5 text-[11px] font-semibold text-gray-600">重试</button>
          </div>
        ) : null}

        {detail ? (
          <div className="space-y-3 p-3">
            <div className="rounded-2xl bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <StoreBadge storeKey={detail.storeKey} storeName={detail.storeName} />
                <StatusPill status={detail.status} />
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div>
                  <div className="text-[10px] text-gray-400">订单金额</div>
                  <div className="mt-0.5 text-[24px] font-bold leading-none" style={{ color: store.accent }}>{money(detail.totalCny)}</div>
                </div>
                <div className="text-right text-[10px] text-gray-400">
                  <div>{detail.itemCount} 件商品</div>
                  <div className="mt-1">来源 {detail.source === "wangka" ? "旺咔商城" : detail.source === "beauty" ? "奢贝美容院" : "米伴精选"}</div>
                </div>
              </div>
              <div className="mt-3 border-t border-gray-100 pt-1">
                <DetailRow label="全局订单号" value={<span className="font-mono">{detail.globalOrderNo}</span>} />
                <DetailRow label="原订单号" value={<span className="font-mono">{detail.legacyOrderNo || "—"}</span>} />
                <DetailRow label="来源状态" value={sourceStatusLabel(detail) || "—"} />
                <DetailRow label="卖方店铺" value={detail.sellerStoreName || detail.storeName || "—"} />
                <DetailRow label="商品主人" value={detail.merchantStoreName || detail.storeName || "—"} />
                <DetailRow label="下单时间" value={detail.createdAt} />
                <DetailRow label="支付时间" value={detail.paidAt} />
                <DetailRow label="发货时间" value={detail.shippedAt} />
                <DetailRow label="完成时间" value={detail.completedAt} />
              </div>
            </div>

            <div className="rounded-2xl bg-white p-4">
              <h4 className="flex items-center gap-1.5 text-[12px] font-bold text-gray-800"><Package className="h-3.5 w-3.5 text-gray-400" />商品明细</h4>
              <div className="mt-2 space-y-2">
                {(detail.items || []).length === 0 ? <p className="text-[11px] text-gray-400">该订单没有商品快照。</p> : null}
                {(detail.items || []).map((item: any, index: number) => (
                  <div key={`${item?.id || index}`} className="flex items-center gap-2.5">
                    <OrderItems items={[item]} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-semibold text-gray-700">{itemName(item)}</div>
                      <div className="mt-0.5 text-[9px] text-gray-400">{item?.skuName || item?.skuId || ""}</div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="text-[11px] font-semibold text-gray-700">{money(itemSubtotal(item))}</div>
                      <div className="mt-0.5 text-[9px] text-gray-400">x{itemQty(item)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {allocations.length ? (
              <div className="rounded-2xl bg-white p-4">
                <h4 className="flex items-center gap-1.5 text-[12px] font-bold text-gray-800"><Wallet className="h-3.5 w-3.5 text-gray-400" />分账明细</h4>
                <div className="mt-2 space-y-2">
                  {allocations.map((line: any) => (
                    <div key={line.id} className="rounded-xl bg-gray-50 px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="min-w-0 truncate text-[10px] font-semibold text-gray-700">{line.productName} · x{line.quantity}</span>
                        <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                          line.status === "settled"
                            ? "bg-emerald-50 text-emerald-600"
                            : line.status === "reversed"
                              ? "bg-red-50 text-red-600"
                              : "bg-amber-50 text-amber-600"
                        }`}>
                          {line.status === "settled" ? "已结算" : line.status === "reversed" ? "已冲回" : "待结算"}
                        </span>
                      </div>
                      <div className="mt-1 grid grid-cols-3 gap-1 text-[9px] text-gray-400">
                        <span>商品主人 {money(line.merchantNetCny)}</span>
                        <span>佣金 {money(line.commissionCny)}</span>
                        <span className="text-right">客户实付 {money(line.customerPaidCny)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="rounded-2xl bg-white p-4">
              <h4 className="flex items-center gap-1.5 text-[12px] font-bold text-gray-800"><Truck className="h-3.5 w-3.5 text-gray-400" />收货与履约</h4>
              <div className="mt-2">
                <DetailRow label="收货人" value={detail.receiverName || "—"} />
                <DetailRow label="手机号" value={detail.receiverPhone || "—"} />
                <DetailRow label="收货地址" value={detail.receiverAddress || "—"} />
                <DetailRow label="物流单号" value={detail.trackingNo || "—"} />
                <DetailRow label="物流公司" value={detail.trackingCompany || "—"} />
                <DetailRow label="买家备注" value={detail.buyerNote || "—"} />
                <DetailRow label="商家备注" value={detail.adminNote || "—"} />
              </div>
            </div>

            <div className="rounded-2xl bg-white p-4">
              <h4 className="flex items-center gap-1.5 text-[12px] font-bold text-gray-800"><Wallet className="h-3.5 w-3.5 text-gray-400" />钱包支付</h4>
              <div className="mt-2">
                <DetailRow label="钱包扣款" value={money(detail.walletDeductCny)} />
                <DetailRow label="USDT 扣款" value={detail.walletDeductUsdt ? `${Number(detail.walletDeductUsdt).toFixed(2)} USDT` : "—"} />
              </div>
              {payments.length ? (
                <div className="mt-2 space-y-2 border-t border-gray-100 pt-2">
                  {payments.map((payment: any) => (
                    <div key={payment.id} className="flex items-center justify-between gap-2 rounded-xl bg-gray-50 px-2.5 py-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-[10px] text-gray-600"><CreditCard className="h-3 w-3 text-gray-400" />{payment.provider} · {payment.assetCode}</span>
                      <span className="shrink-0 text-[10px] font-semibold text-gray-700">{money(payment.cnyValue)} · {payment.status === "refunded" ? "已退款" : "已支付"}</span>
                    </div>
                  ))}
                </div>
              ) : detail.walletDeductCny > 0 || detail.walletDeductUsdt > 0 ? (
                <p className="mt-2 border-t border-gray-100 pt-2 text-[10px] text-gray-400">历史订单仅记录扣款金额，暂无支付流水明细。</p>
              ) : <p className="mt-2 border-t border-gray-100 pt-2 text-[10px] text-gray-400">该订单未使用钱包支付。</p>}
            </div>

            <div className="rounded-2xl bg-white p-4">
              <h4 className="flex items-center gap-1.5 text-[12px] font-bold text-gray-800"><Layers className="h-3.5 w-3.5 text-gray-400" />状态事件</h4>
              {events.length === 0 ? <p className="mt-2 text-[10px] text-gray-400">暂无状态事件（历史订单已归档）。</p> : (
                <div className="mt-3 space-y-3">
                  {events.map((event: any) => (
                    <div key={event.id} className="flex gap-2.5">
                      <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-orange-400" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[10px] font-semibold text-gray-700">{event.eventType}{event.toStatus ? ` · ${STATUS_META[event.toStatus]?.label || event.toStatus}` : ""}</div>
                        <div className="mt-0.5 text-[9px] text-gray-400">{event.createdAt}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl bg-white p-4">
              <h4 className="flex items-center gap-1.5 text-[12px] font-bold text-gray-800"><Boxes className="h-3.5 w-3.5 text-gray-400" />库存预留</h4>
              {reservations.length === 0 ? <p className="mt-2 text-[10px] text-gray-400">该订单暂无库存预留记录。</p> : (
                <div className="mt-2 space-y-1.5">
                  {reservations.map((reservation: any) => (
                    <div key={reservation.id} className="flex items-center justify-between gap-2 text-[10px]">
                      <span className="truncate text-gray-600">{reservation.productKey}{reservation.skuId ? ` / ${reservation.skuId}` : ""}</span>
                      <span className="shrink-0 text-gray-400">x{reservation.quantity} · {reservation.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <a href={detail.legacyUrl} className="flex items-center justify-center gap-1.5 rounded-2xl bg-gray-900 py-3 text-[12px] font-semibold text-white">
              打开原门店后台处理 <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function CommerceOrdersPanel({ initialStoreKey = "all" }: { initialStoreKey?: string } = {}) {
  const [storeKey, setStoreKey] = useState(initialStoreKey);
  const [status, setStatus] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selectedOrderId, setSelectedOrderId] = useState(0);
  const [storePickerOpen, setStorePickerOpen] = useState(false);
  const [storeQuery, setStoreQuery] = useState("");
  const storePickerRef = useRef<HTMLDivElement>(null);
  const pageSize = 10;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    if (!storePickerOpen) return;
    function closeOnOutside(event: PointerEvent) {
      if (storePickerRef.current && !storePickerRef.current.contains(event.target as Node)) {
        setStorePickerOpen(false);
      }
    }
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, [storePickerOpen]);

  const storesQuery = mtrpc.commerce.stores.useQuery(undefined, { retry: 1 });
  const catalogQuery = trpc.supplier.adminCatalog.useQuery(undefined, { retry: false, staleTime: 5 * 60 * 1000 });
  const ordersQuery = mtrpc.commerce.orders.useQuery(
    { storeKey, status, search, page, pageSize },
    { retry: 1, placeholderData: (previous: any) => previous }
  );

  const stores: any[] = Array.isArray(storesQuery.data) ? storesQuery.data : [];
  const orders: any[] = ordersQuery.data?.orders || [];
  const total = Number(ordersQuery.data?.total || 0);
  const statusCounts: Record<string, number> = ordersQuery.data?.statusCounts || {};
  const storeCounts: any[] = ordersQuery.data?.storeCounts || [];
  const maxPage = Math.max(1, Math.ceil(total / pageSize));
  const currentPage = Math.min(page, maxPage);
  const isFetching = ordersQuery.isFetching || storesQuery.isFetching;
  const productImageMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const product of catalogQuery.data?.products ?? []) {
      if (product.productKey && product.image) map[product.productKey] = product.image;
    }
    return map;
  }, [catalogQuery.data]);

  const storeTabs = useMemo(() => {
    const allCount = storeCounts.reduce((sum, item) => sum + Number(item.count || 0), 0);
    return [
      { key: "all", label: "全部", count: allCount, accent: "#1F2937" },
      ...stores.map((store) => ({
        key: store.storeKey,
        label: store.name,
        count: Number(storeCounts.find((item) => item.storeKey === store.storeKey)?.count ?? store.orderCount ?? 0),
        accent: storeMeta(store.storeKey).accent,
      })),
    ];
  }, [stores, storeCounts]);

  const selectedStore = storeTabs.find((tab) => tab.key === storeKey) ?? storeTabs[0];
  const activeStore = storeKey === "all" ? null : stores.find((store) => store.storeKey === storeKey) ?? null;
  const filteredStoreTabs = useMemo(() => {
    const query = storeQuery.trim().toLowerCase();
    if (!query) return storeTabs;
    return storeTabs.filter((tab) => tab.key === "all" || tab.label.toLowerCase().includes(query));
  }, [storeTabs, storeQuery]);

  function selectStore(key: string) {
    setStoreKey(key);
    setPage(1);
    setStorePickerOpen(false);
    setStoreQuery("");
  }

  const summaryCards = [
    { key: "pending", label: "待处理", color: "text-amber-600" },
    { key: "confirmed", label: "已确认", color: "text-blue-600" },
    { key: "shipped", label: "已发货", color: "text-emerald-600" },
    { key: "delivered", label: "已完成", color: "text-gray-600" },
  ];

  return (
    <ProductImageContext.Provider value={productImageMap}>
      <div className="space-y-3">
      <div className="grid grid-cols-4 gap-1.5">
        {summaryCards.map((card) => {
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => { setStatus(status === card.key ? "all" : card.key); setPage(1); }}
              className={`flex min-w-0 items-center justify-center gap-1 rounded-xl bg-white px-1.5 py-2 transition ${status === card.key ? "ring-2 ring-orange-300" : ""}`}
            >
              <span className="truncate text-[9px] text-gray-500">{card.label}</span>
              <span className={`shrink-0 text-[13px] font-bold leading-none ${card.color}`}>{isFetching && !ordersQuery.data ? "—" : Number(statusCounts[card.key] || 0)}</span>
            </button>
          );
        })}
      </div>

      <div className="rounded-2xl bg-white p-2.5">
        <div className="flex items-center gap-1.5">
          <div
            ref={storePickerRef}
            className="relative w-[96px] shrink-0"
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setStorePickerOpen(false);
                setStoreQuery("");
              }
            }}
          >
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={storePickerOpen}
              onClick={() => setStorePickerOpen((open) => !open)}
              className="flex h-10 w-full items-center justify-between gap-1 rounded-xl bg-gray-50 px-2.5 text-left"
            >
              <span className="truncate text-[11px] font-semibold text-gray-800">{selectedStore?.label ?? "全部"}</span>
              <ChevronDown className={`h-4 w-4 shrink-0 text-gray-400 transition-transform ${storePickerOpen ? "rotate-180" : ""}`} />
            </button>

            {storePickerOpen ? (
              <div className="absolute left-0 top-full z-40 mt-2 w-[280px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl">
                <div className="border-b border-gray-100 p-2">
                  <div className="flex min-h-10 items-center gap-2 rounded-xl bg-gray-50 px-3">
                    <Search className="h-4 w-4 shrink-0 text-gray-400" />
                    <input
                      autoFocus
                      value={storeQuery}
                      onChange={(event) => setStoreQuery(event.target.value)}
                      placeholder="搜索门店"
                      aria-label="搜索门店"
                      inputMode="search"
                      className="min-h-10 w-full min-w-0 bg-transparent text-[14px] text-gray-700 outline-none placeholder:text-gray-400"
                    />
                    {storeQuery ? (
                      <button type="button" aria-label="清空搜索" onClick={() => setStoreQuery("")} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-gray-400 active:bg-gray-200">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                </div>
                <div role="listbox" aria-label="选择门店" className="max-h-[240px] overflow-y-auto p-1.5">
                  {filteredStoreTabs.length === 0 ? (
                    <p className="px-3 py-6 text-center text-xs text-gray-400">没有匹配的门店</p>
                  ) : filteredStoreTabs.map((tab) => {
                    const active = storeKey === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => selectStore(tab.key)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left ${active ? "bg-orange-50 text-orange-700" : "text-gray-700 active:bg-gray-50"}`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <Store className={`h-4 w-4 shrink-0 ${active ? "text-orange-500" : "text-gray-400"}`} />
                          <span className="truncate text-[13px] font-semibold">{tab.label}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2">
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${active ? "bg-white text-orange-700" : "bg-gray-100 text-gray-500"}`}>{tab.count}</span>
                          {active ? <Check className="h-4 w-4" /> : null}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}
          </div>

          <div className="flex h-10 min-w-0 flex-1 items-center gap-1.5 rounded-xl bg-gray-50 px-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-gray-400" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="搜索订单"
              aria-label="搜索订单"
              className="h-10 min-w-0 flex-1 bg-transparent text-[11px] text-gray-700 outline-none placeholder:text-gray-400"
            />
            {searchInput ? (
              <button type="button" aria-label="清空订单搜索" onClick={() => setSearchInput("")} className="shrink-0 text-gray-400">
                <X className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          <select
            value={status}
            onChange={(event) => { setStatus(event.target.value); setPage(1); }}
            aria-label="订单状态"
            className="h-10 w-[64px] shrink-0 cursor-pointer appearance-none rounded-xl bg-gray-50 px-1 text-center text-[10px] font-semibold text-gray-700 outline-none"
          >
            {STATUS_OPTIONS.map((option) => <option key={option.key} value={option.key}>{option.label}</option>)}
          </select>
        </div>
      </div>

      {activeStore ? (
        <MibanStoreAccountCard
          storeId={Number(activeStore.id)}
          storeName={String(activeStore.name || "")}
          onChanged={() => {
            void ordersQuery.refetch();
            void storesQuery.refetch();
          }}
        />
      ) : null}

      {ordersQuery.isError || storesQuery.isError ? (
        <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-[11px] leading-5 text-red-600">
          订单读取失败：{ordersQuery.error?.message || storesQuery.error?.message || "请重试"}
        </p>
      ) : null}

      {ordersQuery.isLoading ? <div role="status" className="rounded-2xl bg-white p-8 text-center text-xs text-gray-400">正在读取统一订单…</div> : null}
      {!ordersQuery.isLoading && !ordersQuery.isError && orders.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center">
          <Package className="mx-auto h-8 w-8 text-gray-200" />
          <p className="mt-3 text-[13px] font-semibold text-gray-600">没有符合条件的订单</p>
          <p className="mt-1 text-[11px] text-gray-400">换个门店或状态筛选试试。</p>
        </div>
      ) : null}

      <div className={`space-y-2 transition-opacity ${isFetching ? "opacity-60" : "opacity-100"}`}>
        {orders.map((order) => <OrderCard key={order.id} order={order} onOpen={(item) => setSelectedOrderId(item.id)} />)}
      </div>

      {total > pageSize ? (
        <div className="flex items-center justify-between rounded-2xl bg-white px-3 py-2">
          <button type="button" disabled={currentPage <= 1} onClick={() => setPage(Math.max(1, currentPage - 1))} className="flex items-center gap-1 rounded-lg bg-gray-100 px-3 py-1.5 text-[10px] font-semibold text-gray-600 disabled:opacity-35">
            <ChevronLeft className="h-3 w-3" />上一页
          </button>
          <span className="text-[10px] text-gray-400">第 {currentPage} / {maxPage} 页</span>
          <button type="button" disabled={currentPage >= maxPage} onClick={() => setPage(Math.min(maxPage, currentPage + 1))} className="flex items-center gap-1 rounded-lg bg-orange-50 px-3 py-1.5 text-[10px] font-semibold text-orange-600 disabled:opacity-35">
            下一页<ChevronRight className="h-3 w-3" />
          </button>
        </div>
      ) : null}

        {selectedOrderId > 0 ? <OrderDetailSheet orderId={selectedOrderId} onClose={() => setSelectedOrderId(0)} /> : null}
      </div>
    </ProductImageContext.Provider>
  );
}
