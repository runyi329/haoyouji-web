import { D35ReadStatus } from "@/components/miban-architecture-d35-read-status";
import { AUTO_CONFIRM_DAYS } from "@shared/auto-confirm";
import { MibanImage } from "./MibanImage";
// @ts-nocheck
import { useState, useEffect, useRef, useMemo } from "react";
import { QRCodeSVG } from "qrcode.react";
import { trpc } from "@/lib/trpc";
import { mtrpc } from "./mibanTrpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Link, useLocation, useSearch } from "wouter";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  Bell,
  Package,
  BookOpen,
  Heart,
  Users,
  ShoppingCart,
  Trash2,
  User,
  ChevronRight,
  TrendingUp,
  Copy,
  Settings,
  MapPin,
  Truck,
  ChevronDown,
  ChevronUp,
  Clock,
  Star,
  CheckCircle2,
  Eye,
  EyeOff,
  Search,
  X,
} from "lucide-react";
import { D37Dialog, D37LiveStatus } from "@/components/miban-architecture-d37-accessibility";
import AddressBook from "./AddressBook";
import LogisticsDetails from "./LogisticsDetails";
import { MibanD39ReorderButton } from "./miban-architecture-d39-ReorderButton";
import { getMibanOrderWalletPaymentSummary } from "@shared/miban-wallet-payment";
import type { mibanOrders } from "../../../../drizzle/schema";
import { MibanOrderInvoiceDetails, type MibanInvoiceRequest } from "./MibanOrderInvoiceDetails";
import { MibanOrderBenefitsDetails } from "./MibanOrderBenefitsDetails";
import MyBenefits from "./MyBenefits";
import MibanAftersalePanel, { MibanAftersaleApplication, MibanAftersaleItemsPanel } from "./MibanAftersalePanel";
import { D05ProblemsPanel, D05CasesIndex } from "./miban-architecture-d05-problems";
import { canOpenAftersale } from "./mibanAftersaleState";
import { MibanSellerInfo } from "./MibanSellerInfo";
import MibanNotificationInbox from "./MibanNotificationInbox";
import { MibanArchitectureD04ReceiptSource } from "./MibanArchitectureD04Receipt";
import { MibanOperationFocusNotice, resolveMibanOperationFocus } from "./mibanOperationFocus";
type OrderItem = Omit<typeof mibanOrders.$inferSelect, "ingredients"> & {
  ingredients: (typeof mibanOrders.$inferSelect)["ingredients"] | string | null;
  trackingNumber?: string | null;
  userName?: string | null;
  userUsername?: string | null;
  userAvatar?: string | null;
  walletPayments?: unknown;
  invoiceRequest?: MibanInvoiceRequest | null;
  seller?: { legalName?: string | null; supplierId?: number | null; status?: string } | null;
  afGiftOrderId?: number | null;
};

function dedupeAddress(addr: string): string {
  return (addr ?? "").replace(/(北京市|上海市|天津市|重庆市)\1/, "$1");
}

// ─── 状态映射 ─────────────────────────────────────────────────────────────────
const STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending: { label: "已付款", color: "text-white bg-orange-600" },
  processing: { label: "已付款", color: "text-white bg-orange-600" },
  confirmed: { label: "已付款", color: "text-white bg-orange-600" },
  packing: { label: "已付款", color: "text-white bg-orange-600" },
  shipped: { label: "已发货", color: "text-white bg-green-600" },
  delivered: { label: "已确认收货", color: "text-white bg-gray-600" },
  cancelled: { label: "已取消", color: "text-white bg-red-600" },
};

const PERSONAL_ORDER_STATUS_TABS = [
  { value: "all", label: "全部" },
  { value: "pending", label: "已付款" },
  { value: "shipped", label: "已发货" },
  { value: "delivered", label: "已确认收货" },
  { value: "cancelled", label: "已取消" },
] as const;

function getPersonalOrderStatus(status: string) {
  return ["pending", "processing", "confirmed", "packing"].includes(status)
    ? "pending"
    : status;
}

function normalizeOrderKeyword(value: string) {
  return value.normalize("NFKC").toLowerCase();
}

function getPersonalOrderSearchText(order: Record<string, any>) {
  const values: string[] = [];
  const collect = (value: unknown) => {
    if (value === null || value === undefined) return;
    if (typeof value === "string" || typeof value === "number") values.push(String(value));
    else if (Array.isArray(value)) value.forEach(collect);
    else if (typeof value === "object") Object.entries(value).forEach(([key, item]) => {
      // 发票申请仅在详情中展示；不把头像或商品图片URL中的随机文件名作为订单关键词。
      if (key !== "ingredients" && key !== "invoiceRequest" && !/avatar|image|img|url|link/i.test(key)) collect(item);
    });
  };
  collect(order);
  try {
    const ingredients = JSON.parse(order.ingredients || "[]");
    collect(ingredients);
    if (Array.isArray(ingredients)) ingredients.forEach(item => {
      if (item?.quantity && item?.unitLabel) values.push(`${item.quantity}${item.unitLabel}`);
    });
  } catch { /* 旧订单快照格式异常不影响其余信息搜索。 */ }
  for (const key of ["totalPrice", "walletDeductCny", "walletDeductUsdt", "totalWeightJin"]) {
    if (order[key] !== null && order[key] !== undefined && Number.isFinite(Number(order[key]))) values.push(Number(order[key]).toFixed(2));
  }
  const paidCny = Math.max(0, Number(order.walletDeductCny || 0));
  const paidUsdt = Math.max(0, Number(order.walletDeductUsdt || 0));
  const total = Math.max(0, Number(order.totalPrice || 0));
  const rate = Math.max(0, Number(order.usdtCnyRateAtOrder || 0)) || (paidUsdt > 0 && total > paidCny ? (total - paidCny) / paidUsdt : 0);
  values.push(`${paidUsdt.toFixed(2)}U`);
  if (rate > 0) values.push(`${(total / rate).toFixed(2)}U`, `${(paidUsdt + paidCny / rate).toFixed(2)}U`);
  values.push(STATUS_MAP[order.status]?.label || "", PERSONAL_ORDER_STATUS_TABS.find(tab => tab.value === getPersonalOrderStatus(order.status))?.label || "");
  for (const key of ["createdAt", "scheduledShipDate", "shippedAt", "deliveredAt"]) {
    if (!order[key]) continue;
    const date = new Date(order[key]);
    if (Number.isNaN(date.getTime())) continue;
    values.push(new Intl.DateTimeFormat("zh-CN", {timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).format(date));
    values.push(new Intl.DateTimeFormat("zh-CN", {timeZone:"Asia/Shanghai",year:"numeric",month:"long",day:"numeric"}).format(date));
  }
  return normalizeOrderKeyword(values.join(" "));
}

// ─── 我的订单 Tab ─────────────────────────────────────────────────────────────
function OrdersTab({ focusedOrderId, onClearFocus }: { focusedOrderId?: number; onClearFocus?: () => void }) {
  const { isAuthenticated, user } = useAuth();
  const [, navigate] = useLocation();
  const orderCardRefs = useRef(new Map<number, { current: HTMLDivElement | null }>());
  const d05Search = useSearch();
  const [d05IndexFocus, setD05IndexFocus] = useState<{ id: string; orderNo: string; source: "items" | "current" | "legacy" } | null>(null);
  const getOrderCardRef = (orderId: number) => {
    if (!orderCardRefs.current.has(orderId)) orderCardRefs.current.set(orderId, { current: null });
    return orderCardRefs.current.get(orderId)!;
  };
  const ordersQuery = mtrpc.order.myOrders.useQuery(undefined, { enabled: isAuthenticated });
  const { data: orders, isLoading, isError, refetch: refetchOrders } = ordersQuery;
  const confirmMutation = mtrpc.order.confirmReceipt.useMutation({
    onSuccess: () => {
      toast.success("确认收货成功！"); setAnnouncement("确认收货成功！");
      refetchOrders();
    },
    onError: (e: any) => { setAnnouncement(e.message ?? "操作失败"); toast.error(e.message ?? "操作失败"); },
  });
  const updateAddressMutation = mtrpc.order.updateAddress.useMutation({
    onSuccess: () => {
      toast.success("地址修改成功！"); setAnnouncement("地址修改成功！");
      refetchOrders();
      setEditAddressOrderId(null);
    },
    onError: (e: any) => { setAnnouncement(e.message ?? "修改失败"); toast.error(e.message ?? "修改失败"); },
  });
  const [announcement, setAnnouncement] = useState("");
  const [now, setNow] = useState(Date.now());
  const [showPrivacy, setShowPrivacy] = useState(true);
  const [editAddressOrderId, setEditAddressOrderId] = useState<number | null>(
    null
  );
  const [editName, setEditName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [aftersaleOrder, setAftersaleOrder] = useState<{ id: number; orderNo: string; status: string } | null>(null);
  useEffect(() => {
    if (!isAuthenticated || !user?.id || isError) { setD05IndexFocus(null); return; }
    const params = new URLSearchParams(d05Search);
    const id = params.get("d05OrderId"), source = params.get("d05Source");
    if (!id || !["items", "current", "legacy"].includes(source ?? "")) return;
    const owned = orders?.find((order: { id: number; userId: number }) => String(order.id) === id && order.userId === user.id);
    if (owned) setD05IndexFocus({ id, orderNo: owned.orderNo, source: source as "items" | "current" | "legacy" });
  }, [d05Search, orders, user?.id, isAuthenticated, isError]);
  // ⚠️ 必须在所有条件性 return 之前声明，否则违反 React hooks 规则
  const [expandedLogistics, setExpandedLogistics] = useState<Set<number>>(new Set());
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchText, setSearchText] = useState("");
  const hiddenCancelledStorageKey = user?.id ? `miban-hidden-cancelled-orders:${user.id}` : "";
  const [hiddenCancelledOrderIds, setHiddenCancelledOrderIds] = useState<Set<number>>(new Set());
  useEffect(() => {
    if (!hiddenCancelledStorageKey) { setHiddenCancelledOrderIds(new Set()); return; }
    try {
      const parsed = JSON.parse(localStorage.getItem(hiddenCancelledStorageKey) || "[]");
      setHiddenCancelledOrderIds(new Set(Array.isArray(parsed) ? parsed.map(Number).filter(Number.isFinite) : []));
    } catch { setHiddenCancelledOrderIds(new Set()); }
  }, [hiddenCancelledStorageKey]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const orderSearchIndex = useMemo(() => new Map<number, string>((orders ?? []).map((order: OrderItem) => [
    order.id,
    getPersonalOrderSearchText({
      ...order,
      userName: order.userName || user?.name || user?.username || "本人",
      userUsername: order.userUsername || user?.username || "",
    }),
  ])), [orders, user?.name, user?.username]);

  if (isLoading)
    return (
      <div className="miban-architecture-d37 space-y-3" aria-busy="true">
        <D37LiveStatus>订单加载中</D37LiveStatus>
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
    );

  if (isError || orders === undefined)
    return (
      <div className="flex flex-col items-center py-16 text-center">
        <Package className="w-10 h-10 mb-3 text-gray-300" />
        <p role="alert" className="text-[13px] text-gray-500 mb-5">订单加载失败，请重试</p>
        <button
          onClick={() => refetchOrders()}
          className="px-6 py-3 rounded-xl text-[13px] font-semibold text-white active:scale-95 transition-transform"
          style={{ background: "#FF6900" }}
        >
          重新加载
        </button>
      </div>
    );

  // 只统计本人接口返回的订单；订阅每一期都是一笔，不以折叠卡片数或商品件数计数。
  // 已取消订单可由买家删除，删除后仅从本人列表隐藏，资金与售后记录仍保留。
  const allOrders = (orders ?? []).filter((order: OrderItem) =>
    (focusedOrderId === undefined || order.id === focusedOrderId) &&
    (focusedOrderId !== undefined || order.status !== "cancelled" || !hiddenCancelledOrderIds.has(order.id))
  );
  const searchTerms = normalizeOrderKeyword(searchText).trim().split(/\s+/).filter(Boolean);
  const hasSearch = searchTerms.length > 0;
  const matchingOrders = hasSearch ? allOrders.filter((order: OrderItem) => {
    const content = orderSearchIndex.get(order.id) || "";
    return searchTerms.every(term => content.includes(term));
  }) : allOrders;
  const statusCounts = Object.fromEntries(PERSONAL_ORDER_STATUS_TABS.map(tab => [
    tab.value,
    tab.value === "all" ? matchingOrders.length : matchingOrders.filter((order: OrderItem) => getPersonalOrderStatus(order.status) === tab.value).length,
  ]));
  const filteredOrders = statusFilter === "all"
    ? matchingOrders
    : matchingOrders.filter((order: OrderItem) => getPersonalOrderStatus(order.status) === statusFilter);

  // ─── 订阅分组：将同一 subscriptionGroupId 的订单合并 ───────────────────────
  const { singleOrders, subscriptionGroups } = (() => {
    const singles: OrderItem[] = [];
    const groups: Map<string, OrderItem[]> = new Map();
    for (const o of filteredOrders as OrderItem[]) {
      // 查看具体状态时直接显示每期订单，避免藏在订阅折叠中，让数量与列表一致。
      if (o.subscriptionGroupId && statusFilter === "all" && !hasSearch) {
        const g = groups.get(o.subscriptionGroupId) ?? [];
        g.push(o);
        groups.set(o.subscriptionGroupId, g);
      } else {
        singles.push(o);
      }
    }
    // 每组内按 subscriptionIndex 排序
    for (const [k, v] of Array.from(groups.entries())) {
      groups.set(
        k,
        v.sort(
          (a, b) => (a.subscriptionIndex ?? 0) - (b.subscriptionIndex ?? 0)
        )
      );
    }
    return { singleOrders: singles, subscriptionGroups: groups };
  })();

  // 将订阅组和单次订单合并成一个渲染列表（订阅组按第1期的 createdAt 排序）
  const renderList: Array<
    | { type: "single"; order: OrderItem }
    | { type: "group"; groupId: string; orders: OrderItem[] }
  > = [];
  for (const [groupId, groupOrders] of Array.from(subscriptionGroups.entries())) {
    renderList.push({ type: "group", groupId, orders: groupOrders });
  }
  for (const o of singleOrders) {
    renderList.push({ type: "single", order: o });
  }
  // 按最新时间排序（取第一条订单的 createdAt）
  renderList.sort((a, b) => {
    const aTime =
      a.type === "single"
        ? new Date(a.order.createdAt).getTime()
        : new Date(a.orders[0].createdAt).getTime();
    const bTime =
      b.type === "single"
        ? new Date(b.order.createdAt).getTime()
        : new Date(b.orders[0].createdAt).getTime();
    return bTime - aTime;
  });

  // 单个订单卡片渲染函数（提取出来供订阅展开时复用）
  const renderOrderCard = (order: OrderItem, isSubChild = false) => {
    const deleteCancelledOrder = () => {
      if (order.status !== "cancelled") return;
      if (!window.confirm(`删除订单 ${order.orderNo || `#${order.id}`}？删除后不再显示在您的订单列表。`)) return;
      setHiddenCancelledOrderIds(previous => {
        const next = new Set(previous);
        next.add(order.id);
        try { localStorage.setItem(hiddenCancelledStorageKey, JSON.stringify(Array.from(next))); } catch { /* 本地隐藏失败不改变订单数据。 */ }
        return next;
      });
      toast.success("订单已删除");
    };
    const status = STATUS_MAP[order.status] ?? {
      label: order.status,
      color: "text-gray-500 bg-gray-100",
    };
    const autoConfirmAt = order.autoConfirmAt
      ? new Date(order.autoConfirmAt).getTime()
      : null;
    const shippedAt = order.shippedAt
      ? new Date(order.shippedAt).getTime()
      : null;
    const confirmDeadline =
      autoConfirmAt ??
      (shippedAt ? shippedAt + AUTO_CONFIRM_DAYS * 24 * 60 * 60 * 1000 : null);
    const msLeft = confirmDeadline ? Math.max(0, confirmDeadline - now) : 0;
    const totalMinutes = Math.floor(msLeft / (1000 * 60));
    const daysLeft = Math.floor(totalMinutes / (60 * 24));
    const hoursLeft = Math.floor((totalMinutes % (60 * 24)) / 60);
    const minsLeft = totalMinutes % 60;
    const countdownText =
      msLeft > 0
        ? daysLeft > 0
          ? `${daysLeft}天${hoursLeft}小时${minsLeft}分后自动确认`
          : hoursLeft > 0
            ? `${hoursLeft}小时${minsLeft}分后自动确认`
            : `${minsLeft}分钟后自动确认`
            : "收货期限已到；存在争议或核对异常时不会自动确认";
    const ingredients: any[] = (() => {
      try {
        return JSON.parse(order.ingredients as string ?? "[]");
      } catch {
        return [];
      }
    })();
    const limitedProductLines = ingredients.filter(
      (item: any) => item?.kind === "limited_product"
    );
    const isLimitedProduct = limitedProductLines.length > 0;
    const limitedProductQuantity = limitedProductLines.reduce(
      (sum: number, item: any) => sum + Number(item.quantity || 0),
      0
    );
    const itemQuantityLabel = isLimitedProduct
      ? limitedProductLines.length === 1
        ? `${limitedProductLines[0].quantity}${limitedProductLines[0].unitLabel}`
        : `${limitedProductLines.length}款 · 共${limitedProductQuantity}件`
      : `${order.totalWeightJin} 斤`;
    const trackingNo = order.trackingNo?.trim() || order.trackingNumber?.trim() || "";
    const hasTracking = !!trackingNo;
    const trackingCompany = order.trackingCompany || "";
    const logisticsExpanded = expandedLogistics.has(order.id);

    // 与管理员卡片使用同一成交快照口径，不用当前汇率重估历史订单。
    const orderTotalCny = Math.max(0, Number(order.totalPrice ?? 0));
    const paidCny = Math.max(0, Number(order.walletDeductCny ?? 0));
    const paidUsdt = Math.max(0, Number(order.walletDeductUsdt ?? 0));
    const displayOrderRate = Math.max(0, Number(order.usdtCnyRateAtOrder ?? 0)) ||
      (paidUsdt > 0 && orderTotalCny > paidCny ? (orderTotalCny - paidCny) / paidUsdt : 0);
    const orderTotalUsdt = displayOrderRate > 0 ? orderTotalCny / displayOrderRate : null;
    const singleLine = limitedProductLines.length === 1 ? limitedProductLines[0] : null;
    const singleQuantity = Number(singleLine?.quantity ?? 0);
    const singleUnit = singleLine?.unitLabel || "件";
    // D39只重建待复核草稿，不沿用地址或再次付款。
    const renderReorderButton = () => (
      <MibanD39ReorderButton
        orderIds={[String(order.id)]}
        className="flex h-7 items-center justify-center rounded-[3px] bg-emerald-600 px-2.5 text-[11px] font-semibold text-white max-[360px]:px-1.5"
      />
    );
    const orderAmountSummary = orderTotalUsdt !== null
      ? singleLine && singleQuantity > 0
        ? `${(orderTotalUsdt / singleQuantity).toFixed(2)}U/${singleUnit} × ${singleQuantity}${singleUnit} = ${orderTotalUsdt.toFixed(2)}U`
        : `= ${orderTotalUsdt.toFixed(2)}U`
      : `¥${orderTotalCny.toFixed(2)}`;
    const originalAssetPayment = getMibanOrderWalletPaymentSummary(order);
    const hasWalletPaymentRecord = Boolean(originalAssetPayment) || paidCny > 0.001 || paidUsdt > 0.000001;
    const walletEquivalent = displayOrderRate > 0
      ? paidUsdt + paidCny / displayOrderRate
      : paidCny <= 0.001 && paidUsdt > 0 ? paidUsdt : null;
    const walletPaymentSummary = originalAssetPayment ?? (walletEquivalent !== null ? `${walletEquivalent.toFixed(2)}U`
      : paidCny > 0 && paidUsdt <= 0 ? `¥${paidCny.toFixed(2)}` : "待核实");
    const ordererName = String(order.userName || user?.name || user?.username || "本人");
    const ordererUsername = String(order.userUsername || user?.username || "");
    const ordererAvatar = order.userAvatar || user?.avatar;
    const createdAtLabel = order.createdAt
      ? new Intl.DateTimeFormat("zh-CN", {
          timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
          hour: "2-digit", minute: "2-digit", hourCycle: "h23",
        }).format(new Date(order.createdAt)) : "--";

    return (
      <div
        key={order.id}
        ref={getOrderCardRef(order.id)}
        data-personal-order-id={order.id}
        className={`bg-white overflow-hidden ${isSubChild ? "border-l-2 border-orange-200 ml-2" : "rounded-2xl shadow-sm border border-gray-100"}`}
      >
        <div className="p-4 space-y-3">
          {/* 与管理员卡片一致的商品缩略图、名称、规格与成交价格。 */}
          <div className="overflow-hidden rounded-xl border border-gray-100 bg-[#fcfcfc]">
            <div className="flex min-h-[64px]">
              {order.productImg ? (
                <MibanImage variant="thumbnail"
                  src={order.productImg}
                  alt={order.recipeName || "商品图片"}
                  className="w-[76px] shrink-0 self-stretch object-cover"
                />
              ) : (
                <div className="flex w-[76px] shrink-0 self-stretch items-center justify-center bg-orange-50 text-orange-300">
                  <Package className="h-6 w-6" />
                </div>
              )}
              <div className="min-w-0 flex-1 py-2.5 px-2.5">
                <h3 className="break-words text-[13px] font-bold leading-5 text-gray-800">
                  {order.recipeName || "定制米"}
                </h3>
                {isLimitedProduct ? (
                  <div className="mt-1 space-y-0.5">
                    {limitedProductLines.map((line: any, index: number) => (
                      <div key={`${line.productKey || line.name}-${line.skuId || index}`} className="flex min-w-0 items-start gap-1 text-[10px] leading-4">
                        <span className="min-w-0 flex-1 break-words text-gray-500">
                          {limitedProductLines.length > 1
                            ? Array.from(new Set([line.name, line.skuName, line.netContentText].filter(Boolean))).join(" · ")
                            : line.netContentText || line.skuName || line.name}
                          {` × ${line.quantity}${line.unitLabel}`}
                        </span>
                        {index === 0 && (
                          <span className="shrink-0 whitespace-nowrap font-bold text-[#FF6900]">
                            {limitedProductLines.length > 1 ? "合计 " : ""}¥{orderTotalCny.toFixed(2)}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mt-1 text-[11px] text-gray-500">
                    {itemQuantityLabel}
                    <span className="ml-2 font-bold text-[#FF6900]">¥{orderTotalCny.toFixed(2)}</span>
                  </div>
                )}
                {(order.subscriptionIndex || order.scheduledShipDate) && (
                  <div className="mt-1 flex flex-wrap gap-x-2 text-[10px] text-orange-500">
                    {order.subscriptionIndex && <span>第{order.subscriptionIndex}期</span>}
                    {order.scheduledShipDate && <span>计划发货：{order.scheduledShipDate}</span>}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 配比功能保留，默认折叠使普通米订单也保持简洁。 */}
          {!isLimitedProduct && ingredients.length > 0 && (
            <details className="border-b border-gray-100 pb-2">
              <summary className="cursor-pointer text-[11px] font-medium text-gray-400">米种配比明细</summary>
              <div className="pt-3">
                {(() => {
              const totalW =
                ingredients.reduce(
                  (s: number, ing: any) => s + (ing.weightJin || 0),
                  0
                ) ||
                Number(order.totalWeightJin) ||
                1;
              const slices = ingredients.map((ing: any) => ({
                ...ing,
                pct:
                  ing.percentage ?? Math.round((ing.weightJin / totalW) * 100),
                color: ing.colorHex ?? "#C8A87A",
              }));
              const R = 44;
              const cx = 52;
              const cy = 52;
              let cumAngle = -Math.PI / 2;
              const paths = slices.map((s: any) => {
                const angle = (s.pct / 100) * 2 * Math.PI;
                const x1 = cx + R * Math.cos(cumAngle);
                const y1 = cy + R * Math.sin(cumAngle);
                cumAngle += angle;
                const x2 = cx + R * Math.cos(cumAngle);
                const y2 = cy + R * Math.sin(cumAngle);
                const large = angle > Math.PI ? 1 : 0;
                const d =
                  slices.length === 1
                    ? `M ${cx} ${cy} m -${R} 0 a ${R} ${R} 0 1 1 ${R * 2} 0 a ${R} ${R} 0 1 1 -${R * 2} 0`
                    : `M ${cx} ${cy} L ${x1} ${y1} A ${R} ${R} 0 ${large} 1 ${x2} ${y2} Z`;
                return { ...s, d };
              });
              return (
                <div className="flex items-center gap-4">
                  <div className="flex-shrink-0">
                    <svg width="104" height="104" viewBox="0 0 104 104">
                      {paths.map((p: any, i: number) => (
                        <path
                          key={i}
                          d={p.d}
                          fill={p.color}
                          stroke="white"
                          strokeWidth="1.5"
                        />
                      ))}
                      <circle cx={cx} cy={cy} r="22" fill="white" />
                      <text
                        x={cx}
                        y={cy - 5}
                        textAnchor="middle"
                        fontSize="9"
                        fill="#999"
                        fontFamily="system-ui"
                      >
                        总计
                      </text>
                      <text
                        x={cx}
                        y={cy + 8}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="bold"
                        fill="#333"
                        fontFamily="system-ui"
                      >
                        {totalW}斤
                      </text>
                    </svg>
                  </div>
                  <div className="flex-1 space-y-1.5 min-w-0">
                    {slices.map((s: any, i: number) => (
                      <div key={i} className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-sm flex-shrink-0"
                          style={{ backgroundColor: s.color }}
                        />
                        <span className="text-[12px] text-gray-700 flex-1 truncate">
                          {s.name}
                        </span>
                        <span className="text-[11px] text-gray-400 flex-shrink-0">
                          {s.weightJin}斤
                        </span>
                        <span
                          className="text-[11px] font-bold flex-shrink-0 w-8 text-right"
                          style={{ color: s.color }}
                        >
                          {s.pct}%
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
                })()}
              </div>
            </details>
          )}

          {/* ── 收货信息 ── */}
          <div className="space-y-2 border-t border-gray-100 pt-2.5">
            <div className="grid grid-cols-[58px_minmax(0,1fr)] items-start gap-x-2 text-[12px] leading-4">
              <span className="flex items-center gap-1 font-medium text-gray-400">
                收货人
                <button
                  data-card-export-hide="true"
                  onClick={() => setShowPrivacy(v => !v)}
                  aria-label={showPrivacy ? "显示收货详情" : "隐藏收货详情"}
                  title={showPrivacy ? "显示收货详情" : "隐藏收货详情"}
                  className="text-gray-400 active:opacity-70 transition-opacity"
                >
                  {showPrivacy ? (
                    <EyeOff className="w-3 h-3" />
                  ) : (
                    <Eye className="w-3 h-3" />
                  )}
                </button>
              </span>
              <span className="min-w-0 break-words text-right font-semibold text-gray-700">
                <span data-d39-private="receiverName">{order.receiverName || "未填写收货人"}</span>
                {order.receiverPhone && <span data-d39-private="receiverPhone" className="ml-2">
                  {showPrivacy
                    ? (order.receiverPhone ?? "").replace(
                        /(\d{3})\d{4}(\d{4})/,
                        "$1****$2"
                      )
                    : order.receiverPhone}
                </span>}
              </span>
            </div>
            <div className="grid grid-cols-[58px_minmax(0,1fr)] items-start gap-x-2 text-[12px] leading-4">
              <span className="font-medium text-gray-400">收货地址</span>
              <span data-d39-private="receiverAddress" className="min-w-0 break-words text-right font-semibold text-gray-700">
                {showPrivacy
                  ? (() => {
                      const a = dedupeAddress(order.receiverAddress ?? "");
                      if (a.length <= 10) return a || "未填写收货地址";
                      return a.slice(0, 8) + "***" + a.slice(-6);
                    })()
                  : dedupeAddress(order.receiverAddress ?? "") || "未填写收货地址"}
              </span>
            </div>
            {order.userNote && (
              <div className="grid grid-cols-[58px_minmax(0,1fr)] items-start gap-x-2 text-[12px] leading-4">
                <span className="font-medium text-gray-400">订单备注</span>
                <span data-d39-private="userNote" className="min-w-0 break-words text-right font-medium text-amber-700">{order.userNote}</span>
              </div>
            )}
          </div>

          <div className="space-y-1.5 border-t border-gray-100 pt-2.5 text-[11px] leading-4">
            <div className="grid grid-cols-[58px_minmax(0,1fr)] items-start gap-x-2">
              <span className="font-medium text-gray-400">订单金额</span>
              <span className="min-w-0 break-words text-right font-semibold text-gray-700">{orderAmountSummary}</span>
            </div>
            <div className="grid grid-cols-[58px_minmax(0,1fr)] items-start gap-x-2">
              <span className="font-medium text-gray-400">
                {order.status === "cancelled" ? "原钱包实扣" : hasWalletPaymentRecord ? "钱包实扣" : "支付记录"}
              </span>
              <span className={`min-w-0 break-words text-right font-semibold ${order.status === "cancelled" ? "text-red-600" : "text-gray-700"}`}>
                {hasWalletPaymentRecord ? walletPaymentSummary : "待核实"}
              </span>
            </div>
          </div>

          <div data-d39-export-exclude="true">
          {order.seller?.legalName ? <MibanSellerInfo orderId={order.id} /> : null}
          <MibanOrderBenefitsDetails order={order} />
          <MibanOrderInvoiceDetails invoiceRequest={order.invoiceRequest} />
          </div>

          <div className="flex items-stretch justify-between gap-2 border-t border-gray-100 pt-2.5">
            <div className="min-w-0 flex-1 space-y-1 text-[11px] leading-4">
              <div className="grid grid-cols-[48px_minmax(0,1fr)] items-start gap-x-2">
                <span className="font-medium text-gray-400">订单号</span>
                <span data-d39-private="orderNo" className="min-w-0 break-all text-right font-semibold text-gray-600">{order.orderNo || `#${order.id}`}</span>
              </div>
              <div className="grid grid-cols-[48px_minmax(0,1fr)] items-start gap-x-2">
                <span className="font-medium text-gray-400">下单人</span>
                <span className="flex w-full min-w-0 items-center justify-end gap-1.5 text-right font-semibold text-gray-600">
                  {ordererAvatar ? (
                    <MibanImage variant="thumbnail" src={ordererAvatar} alt={`${ordererName}头像`} className="h-4 w-4 shrink-0 rounded-full border border-gray-100 object-cover" onError={event => { event.currentTarget.style.display = "none"; }} />
                  ) : (
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-400"><User className="h-2.5 w-2.5" /></span>
                  )}
                  <span data-d39-private="ordererName" className="min-w-0 break-words text-right">
                    {ordererName}
                    {ordererUsername && ordererUsername !== ordererName && (
                      <span className="font-normal text-gray-400">{`（${ordererUsername}）`}</span>
                    )}
                  </span>
                </span>
              </div>
              <div className="grid grid-cols-[48px_minmax(0,1fr)] items-start gap-x-2">
                <span className="font-medium text-gray-400">下单时间</span>
                <span className="min-w-0 break-words text-right font-semibold text-gray-600">{createdAtLabel}</span>
              </div>
            </div>
            {/* 个人页仅消费订单状态，不开放管理员状态下拉或删单功能。 */}
            {order.status !== "pending" && order.status !== "cancelled" && (
              <div className="flex shrink-0 items-end">
                <span className={`flex h-7 items-center justify-center rounded-[3px] px-2.5 text-[11px] font-semibold ${status.color}`}>
                  {status.label}
                </span>
              </div>
            )}
          </div>

          <MibanArchitectureD04ReceiptSource order={order} />
          {/* ── 物流信息 ── */}
          {hasTracking ? (
            <div data-card-export-hide="true" className="min-w-0 border-t border-gray-100 pt-2">
              <div className="flex min-w-0 items-center justify-between gap-2">
                <div className="flex min-w-0 flex-1 items-start gap-1.5">
                  <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#FF6900]" />
                  <div className="min-w-0">
                    <p className="break-words text-[12px] font-medium text-gray-700">
                      {trackingCompany || "快递"}
                    </p>
                    <p className="break-all font-mono text-[11px] leading-4 text-gray-400">
                      {trackingNo}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-expanded={logisticsExpanded}
                  aria-controls={`order-logistics-${order.id}`}
                  onClick={() => setExpandedLogistics(current => {
                    const next = new Set(current);
                    if (next.has(order.id)) next.delete(order.id);
                    else next.add(order.id);
                    return next;
                  })}
                  className="flex shrink-0 items-center gap-1 rounded-[3px] bg-[#FF6900] px-2.5 py-1.5 text-[11px] font-semibold text-white active:opacity-80"
                >
                  {logisticsExpanded ? "收起物流" : "物流详情"}
                  {logisticsExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                </button>
              </div>
              {logisticsExpanded && (
                <div id={`order-logistics-${order.id}`} className="mt-2 min-w-0">
                  <LogisticsDetails
                    orderId={order.id}
                    trackingCompany={trackingCompany}
                    trackingNo={trackingNo}
                  />
                </div>
              )}
            </div>
          ) : (
            order.status !== "pending" &&
            order.status !== "cancelled" &&
            order.status !== "delivered" && (
              <div data-card-export-hide="true" className="min-w-0 border-t border-gray-100 pt-2">
                <div className="flex min-w-0 items-start gap-1.5">
                  <Truck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-300" />
                  <span className="min-w-0 break-words text-[11px] leading-4 text-gray-400">
                    {order.status === "shipped"
                      ? trackingCompany === "无需快递"
                        ? "无需快递，商家已直接发货"
                        : "商家尚未填写快递单号，请联系商家"
                      : "配货完成后将更新物流信息"}
                  </span>
                </div>
              </div>
            )
          )}

          {order.status === "pending" && (
            <div data-personal-order-footer="true" className={`grid ${order.afGiftOrderId ? "grid-cols-5" : "grid-cols-4"} gap-1.5 border-t border-gray-100 pt-2`}>
              <span className={`flex h-11 items-center justify-center rounded-[4px] text-[11px] font-semibold ${status.color}`}>
                {status.label}
              </span>
              <button
                data-card-export-hide="true"
                onClick={() => {
                  setEditAddressOrderId(order.id);
                  setEditName(order.receiverName ?? "");
                  setEditPhone(order.receiverPhone ?? "");
                  setEditAddress(order.receiverAddress ?? "");
                }}
                className="flex h-11 items-center justify-center rounded-[4px] bg-sky-600 text-[11px] font-semibold text-white active:opacity-80"
              >
                修改地址
              </button>
              <div data-card-export-hide="true" className="min-w-0 [&>button]:h-11 [&>button]:w-full [&>button]:rounded-[4px] [&>button]:px-0">
                {renderReorderButton()}
              </div>
              <button
                data-card-export-hide="true"
                type="button"
                onClick={() => setAftersaleOrder({ id: order.id, orderNo: order.orderNo ?? "", status: order.status })}
                className="flex h-11 items-center justify-center rounded-[4px] bg-rose-500 text-[11px] font-semibold text-white active:opacity-80"
              >
                售后
              </button>
              {order.afGiftOrderId && (
                <a
                  data-card-export-hide="true"
                  href={`/ledger/52/crypto-prediction?mibanOrderId=${order.id}`}
                  className="flex h-11 items-center justify-center rounded-[4px] bg-violet-600 text-[11px] font-semibold text-white active:opacity-80"
                >
                  优惠
                </a>
              )}
            </div>
          )}

          {/* ── 管理员备注 ── */}
          {order.adminNote && (
            <div data-card-export-hide="true" className="bg-amber-50 rounded-xl px-3 py-2 flex items-start gap-1.5">
              <span className="text-[11px] text-amber-600 font-semibold flex-shrink-0">
                客服备注：
              </span>
              <span className="text-[11px] text-amber-700">
                {order.adminNote}
              </span>
            </div>
          )}

          {/* ── 确认收货（已发货状态） ── */}
          {order.status === "shipped" && (
            <div data-card-export-hide="true" className="pt-2 border-t border-gray-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[11px] text-amber-600">
                    {countdownText}
                  </span>
                </div>
                <button
                  onClick={() => {
                    if (window.confirm("确认已收到货物？")) {
                      confirmMutation.mutate({ orderId: order.id });
                    }
                  }}
                  disabled={confirmMutation.isPending}
                  className="flex items-center gap-1 px-4 py-1.5 rounded-lg text-[12px] font-semibold text-white active:scale-95 transition-transform disabled:opacity-60"
                  style={{ background: "#FF6900" }}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  确认收货
                </button>
              </div>
            </div>
          )}

          {/* D33: server resolves frozen product lines; old unknown orders remain read-only history. */}
          {order.status === "delivered" && (
            <div data-card-export-hide="true" className="pt-2 border-t border-gray-100 flex justify-end">
              <button
                onClick={() => {
                  window.location.href = `/p/proj_hzxm2t/review?orderId=${order.id}`;
                }}
                className="flex items-center gap-1 px-4 py-1.5 rounded-lg text-[12px] font-semibold active:scale-95 transition-transform border border-amber-400 text-amber-600 bg-amber-50"
              >
                <Star className="w-3.5 h-3.5" />
                去评价
              </button>
            </div>
          )}
          {/* 售后独立一行，360px 下不挤压原地址 / 再购 / 保存图片按钮。 */}
          {order.status !== "pending" && canOpenAftersale(order.status) && (
            <div data-card-export-hide="true" className="border-t border-gray-100 pt-2">
              <button type="button" onClick={() => setAftersaleOrder({ id: order.id, orderNo: order.orderNo ?? "", status: order.status })} className="flex min-h-11 w-full items-center justify-center rounded-xl border border-orange-200 px-3 py-2 text-sm font-semibold text-orange-700">
                售后
              </button>
            </div>
          )}
          {order.status !== "pending" && (
            order.status === "cancelled" ? (
              <div data-card-export-hide="true" className="grid grid-cols-3 gap-1.5 border-t border-gray-100 pt-2">
                <span className={`flex h-11 items-center justify-center rounded-[4px] text-[11px] font-semibold ${status.color}`}>
                  {status.label}
                </span>
                <button
                  type="button"
                  onClick={deleteCancelledOrder}
                  className="flex h-11 items-center justify-center rounded-[4px] border border-red-200 bg-red-50 text-[11px] font-semibold text-red-600 active:opacity-80"
                >
                  删除
                </button>
                <div data-card-export-hide="true" className="min-w-0 [&>button]:h-11 [&>button]:w-full [&>button]:rounded-[4px] [&>button]:px-0">
                  {renderReorderButton()}
                </div>
              </div>
            ) : (
              <div data-card-export-hide="true" className="flex items-center justify-end gap-1.5 pt-1">
                {order.afGiftOrderId && (
                  <a
                    href={`/ledger/52/crypto-prediction?mibanOrderId=${order.id}`}
                    className="flex h-11 items-center justify-center rounded-[4px] bg-violet-600 px-3 text-[11px] font-semibold text-white active:opacity-80"
                  >
                    优惠
                  </a>
                )}
                {renderReorderButton()}
              </div>
            )
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="miban-architecture-d37 space-y-4">
      <D37LiveStatus>{announcement || `当前筛选 ${filteredOrders.length} 笔订单`}</D37LiveStatus>
      <D35ReadStatus query={ordersQuery} label="本人订单" empty={orders?.length === 0} />
      <MibanOperationFocusNotice orderId={focusedOrderId} onClear={onClearFocus} />
      <div role="tablist" aria-label="订单状态筛选" className="grid grid-cols-5 gap-1">
        {PERSONAL_ORDER_STATUS_TABS.map(tab => {
          const selected = statusFilter === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              id={`d37-order-tab-${tab.value}`}
              tabIndex={selected ? 0 : -1}
              aria-controls="d37-personal-order-results"
              aria-selected={selected}
              onKeyDown={event => {
                const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
                if (!keys.includes(event.key)) return;
                event.preventDefault();
                const index = PERSONAL_ORDER_STATUS_TABS.findIndex(item => item.value === tab.value);
                const next = event.key === "Home" ? 0 : event.key === "End" ? PERSONAL_ORDER_STATUS_TABS.length - 1 : (index + (event.key === "ArrowRight" ? 1 : -1) + PERSONAL_ORDER_STATUS_TABS.length) % PERSONAL_ORDER_STATUS_TABS.length;
                const nextValue = PERSONAL_ORDER_STATUS_TABS[next].value;
                setAnnouncement(""); setStatusFilter(nextValue);
                document.getElementById(`d37-order-tab-${nextValue}`)?.focus();
              }}
              aria-label={`${tab.label}，${statusCounts[tab.value]}笔订单`}
              data-order-status-filter={tab.value}
              onClick={() => { setAnnouncement(""); setStatusFilter(tab.value); }}
              className={`flex min-w-0 flex-col items-center gap-0.5 rounded-[3px] py-2 transition-colors ${selected ? "bg-orange-600 text-white" : "bg-white text-gray-500"}`}
            >
              <span className={`text-[18px] font-bold leading-5 ${selected ? "text-white" : "text-gray-700"}`}>{statusCounts[tab.value]}</span>
              <span className="whitespace-nowrap text-[11px] leading-4">{tab.label}</span>
            </button>
          );
        })}
      </div>
      <label htmlFor="d37-personal-order-search" className="sr-only">搜索订单关键词</label>
      <div role="search" className="flex items-center gap-2 rounded-[3px] border border-gray-200 bg-white px-3 py-2">
        <Search className="h-4 w-4 shrink-0 text-gray-400" />
        <input
          id="d37-personal-order-search"
          type="search"
          aria-label="搜索订单关键词"
          placeholder="搜索订单内任意关键词"
          value={searchText}
          onChange={event => { setAnnouncement(""); setSearchText(event.target.value); }}
          className="min-w-0 flex-1 bg-transparent text-[16px] text-gray-700 outline-none placeholder:text-gray-400 [&::-webkit-search-cancel-button]:hidden"
        />
        {searchText && (
          <button type="button" aria-label="清空订单搜索" onClick={() => { setAnnouncement(""); setSearchText(""); }} className="flex h-6 w-6 shrink-0 items-center justify-center text-gray-400">
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
      {hasSearch && <p className="text-[11px] text-gray-400">当前筛选 {filteredOrders.length} 笔订单</p>}
      <div id="d37-personal-order-results" role="tabpanel" aria-labelledby={`d37-order-tab-${statusFilter}`} className="space-y-3">
      {filteredOrders.length === 0 && (
        <div className="flex flex-col items-center py-12 text-center">
          <Package className="mb-3 h-10 w-10 text-gray-200" />
          <p className="text-[13px] text-gray-400">{isError ? "更新失败；仅显示上次核验的订单筛选结果，请重试" : !allOrders.length ? "还没有订单记录" : hasSearch ? "没有匹配的订单，试试其他关键词或状态" : "暂无对应状态订单"}</p>
          {!allOrders.length && (
            <Link href="/p/proj_hzxm2t/diy" className="mt-5 inline-flex items-center rounded-[3px] bg-orange-600 px-5 py-2 text-[13px] font-semibold text-white">去 DIY 工坊下单</Link>
          )}
        </div>
      )}
      {renderList.map(item => {
        if (item.type === "single") {
          return renderOrderCard(item.order);
        }
        // ── 订阅组卡片 ──
        const { groupId, orders: groupOrders } = item;
        const firstOrder = groupOrders[0];
        const subMonths = firstOrder.subscriptionMonths ?? groupOrders.length;
        let annualRiceLine: { quantity: number; unitLabel: string } | null = null;
        try {
          const lines = typeof firstOrder.ingredients === "string"
            ? JSON.parse(firstOrder.ingredients) : firstOrder.ingredients;
          const line = Array.isArray(lines) ? lines.find(line =>
            line?.kind === "limited_product" &&
            ["midaniang-classic-rice-gift", "midaniang-family-rice-gift"].includes(line.productKey)
          ) : null;
          if (subMonths === 12 && Number.isInteger(line?.quantity) && line.quantity > 0 && line.unitLabel) {
            annualRiceLine = { quantity: line.quantity, unitLabel: line.unitLabel };
          }
        } catch { /* 历史订单快照异常不影响原有订阅展示。 */ }
        const totalGroupPrice = groupOrders.reduce(
          (s, o) => s + Number(o.totalPrice),
          0
        );
        const isExpanded = expandedGroups.has(groupId);
        const completedCount = groupOrders.filter(
          o => o.status === "delivered"
        ).length;
        const shippedCount = groupOrders.filter(
          o => o.status === "shipped"
        ).length;
        const pendingCount = groupOrders.filter(
          o => o.status === "pending"
        ).length;
        return (
          <div
            key={groupId}
            className="bg-white rounded-2xl shadow-sm border border-orange-200 overflow-hidden"
          >
            {/* 订阅组头部 */}
            <div className="px-4 py-3 bg-orange-50 border-b border-orange-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-[12px] font-bold text-[#FF6900]">
                    {annualRiceLine ? "全年计划" : "订阅计划"}
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-600 font-semibold">
                    {subMonths}期
                  </span>
                  <span className="text-[11px] text-gray-400">
                    共{groupOrders.length}单
                  </span>
                </div>
                <span className="text-[16px] font-bold text-black">
                  ¥{totalGroupPrice.toFixed(2)}
                </span>
              </div>
              <div className="flex items-center gap-3 mt-1.5">
                <span className="text-[11px] text-gray-500">
                  {firstOrder.recipeName || "定制米"} ·{" "}
                  {annualRiceLine
                    ? `每月${annualRiceLine.quantity}${annualRiceLine.unitLabel}，连续12个月`
                    : `${firstOrder.totalWeightJin}斤/期`}
                </span>
                <div className="flex items-center gap-1.5 ml-auto">
                  {completedCount > 0 && (
                    <span className="text-[10px] text-gray-500 bg-gray-100 px-1.5 py-0.5 rounded-full">
                      已完成{completedCount}
                    </span>
                  )}
                  {shippedCount > 0 && (
                    <span className="text-[10px] text-green-600 bg-green-50 px-1.5 py-0.5 rounded-full">
                      运输中{shippedCount}
                    </span>
                  )}
                  {pendingCount > 0 && (
                    <span className="text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded-full">
                      已付款{pendingCount}
                    </span>
                  )}
                </div>
              </div>
              {/* 进度条 */}
              <div className="mt-2 h-1.5 bg-orange-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#FF6900] rounded-full transition-all"
                  style={{
                    width: `${(completedCount / groupOrders.length) * 100}%`,
                  }}
                />
              </div>
              <div className="flex items-center justify-between mt-1">
                <span className="text-[10px] text-gray-400">
                  进度 {completedCount}/{groupOrders.length}
                </span>
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  aria-controls={`d37-subscription-${groupId}`}
                  onClick={() =>
                    setExpandedGroups(prev => {
                      const next = new Set(prev);
                      if (next.has(groupId)) next.delete(groupId);
                      else next.add(groupId);
                      return next;
                    })
                  }
                  className="flex items-center gap-1 text-[11px] text-[#FF6900] font-semibold active:opacity-70"
                >
                  {isExpanded ? "收起" : "展开明细"}
                  <ChevronRight
                    className={`w-3.5 h-3.5 transition-transform ${isExpanded ? "rotate-90" : ""}`}
                  />
                </button>
              </div>
            </div>
            {/* 展开的子订单列表 */}
            {isExpanded && (
              <div id={`d37-subscription-${groupId}`} className="divide-y divide-gray-100">
                {groupOrders.map(o => renderOrderCard(o, true))}
              </div>
            )}
          </div>
        );
      })}

      </div>
      {/* 修改地址弹窗 */}
      {editAddressOrderId !== null && (
        <D37Dialog open title="修改收货地址" description="核对收货人、手机和完整地址后确认修改。" busy={updateAddressMutation.isPending} onClose={() => setEditAddressOrderId(null)} showCloseButton={false} className="space-y-4">
          <div className="space-y-4">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-[16px] font-bold text-black">修改收货地址</h3>
              <button
                type="button"
                aria-label="关闭修改收货地址"
                disabled={updateAddressMutation.isPending}
                onClick={() => setEditAddressOrderId(null)}
                className="flex h-11 w-11 items-center justify-center text-gray-400 text-[20px] leading-none"
              >
                ×
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label htmlFor="d37-order-edit-name" className="text-[12px] text-gray-500 mb-1 block">
                  收货人
                </label>
                <input
                  id="d37-order-edit-name" autoComplete="name"
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  placeholder="姓名"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-[16px] outline-none focus:border-orange-400"
                />
              </div>
              <div>
                <label htmlFor="d37-order-edit-phone" className="text-[12px] text-gray-500 mb-1 block">
                  手机号
                </label>
                <input
                  id="d37-order-edit-phone" autoComplete="tel" inputMode="tel"
                  value={editPhone}
                  onChange={e => setEditPhone(e.target.value)}
                  placeholder="手机号"
                  type="tel"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-[16px] outline-none focus:border-orange-400"
                />
              </div>
              <div>
                <label htmlFor="d37-order-edit-address" className="text-[12px] text-gray-500 mb-1 block">
                  收货地址
                </label>
                <textarea
                  id="d37-order-edit-address" autoComplete="street-address"
                  value={editAddress}
                  onChange={e => setEditAddress(e.target.value)}
                  placeholder="请输入完整收货地址"
                  rows={3}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-[16px] outline-none focus:border-orange-400 resize-none"
                />
              </div>
            </div>
            <button
              onClick={() =>
                updateAddressMutation.mutate({
                  orderId: editAddressOrderId,
                  receiverName: editName,
                  receiverPhone: editPhone,
                  receiverAddress: editAddress,
                })
              }
              disabled={
                updateAddressMutation.isPending ||
                !editName.trim() ||
                !editPhone.trim() ||
                !editAddress.trim()
              }
              className="w-full py-3 rounded-xl text-[15px] font-bold text-white active:scale-95 transition-transform disabled:opacity-50"
              style={{ background: "#FF6900" }}
            >
              {updateAddressMutation.isPending ? "提交中..." : "确认修改"}
            </button>
            <D37LiveStatus>{updateAddressMutation.isPending ? "地址修改提交中" : announcement}</D37LiveStatus>
          </div>
        </D37Dialog>
      )}
      {d05IndexFocus && user?.id && !isError && orders?.some((order: { id: number; userId: number }) => String(order.id) === d05IndexFocus.id && order.userId === user.id) && <div role="dialog" aria-modal="true" aria-label="原案件处理入口" className="fixed inset-0 z-50 overflow-y-auto bg-black/40 px-3 py-6">
        <div className="mx-auto w-full min-w-0 max-w-[480px] space-y-3 rounded-2xl bg-[#F8F6F3] p-3">
          <button type="button" className="flex min-h-11 w-full items-center justify-end text-sm" onClick={() => setD05IndexFocus(null)}>返回订单</button>
          {d05IndexFocus.source === "items" ? <MibanAftersaleItemsPanel key={`d05-original-items:${user.id}:${d05IndexFocus.id}`} actorId={user.id} ready={isAuthenticated && !isError} mode="buyer" orderId={d05IndexFocus.id} orderNo={d05IndexFocus.orderNo} readOnly={false} onChanged={() => void refetchOrders()} /> : Number.isSafeInteger(Number(d05IndexFocus.id)) ? <MibanAftersalePanel key={`d05-original-old:${user.id}:${d05IndexFocus.id}`} mode="buyer" focusedOrderId={Number(d05IndexFocus.id)} /> : <p role="alert">旧处理入口ID范围待平台核对</p>}
        </div>
      </div>}
      {aftersaleOrder && user?.id && orders?.some((order: { id: number; userId: number }) => order.id === aftersaleOrder.id && order.userId === user.id) && (["shipped", "delivered"].includes(aftersaleOrder.status) ? <div role="dialog" aria-modal="true" aria-label="已发货商品售后" className="fixed inset-0 z-50 overflow-y-auto bg-black/40 px-3 py-6">
        <div className="mx-auto w-full min-w-0 max-w-[480px] space-y-3 rounded-2xl bg-[#F8F6F3] p-3">
          <button type="button" aria-label="关闭已发货售后" className="flex min-h-11 w-full items-center justify-end gap-2 text-sm text-gray-600" onClick={() => setAftersaleOrder(null)}>返回订单<X className="h-4 w-4" /></button>
          <MibanAftersaleItemsPanel key={`buyer-items:${user.id}:${aftersaleOrder.id}`} actorId={user.id} ready={isAuthenticated && !isError} mode="buyer" orderId={String(aftersaleOrder.id)} orderNo={aftersaleOrder.orderNo} readOnly={false} onChanged={() => void refetchOrders()} />
        </div>
      </div> : <MibanAftersaleApplication key={aftersaleOrder.id} order={aftersaleOrder} onClose={() => setAftersaleOrder(null)} onSubmitted={() => {
        toast.success("售后申请已提交，到账以真实退款记录为准");
        setAftersaleOrder(null);
        void refetchOrders();
      }} />)}
    </div>
  );
}

// ─── 我的配方 Tab ─────────────────────────────────────────────────────────────
function RecipesTab() {
  const { isAuthenticated } = useAuth();
  const recipesQuery = mtrpc.recipe.list.useQuery(undefined, { enabled: isAuthenticated });
  const { data: recipes, isLoading, refetch } = recipesQuery;
  const deleteMutation = mtrpc.recipe.delete.useMutation({
    onSuccess: () => {
      toast.success("配方已删除");
      refetch();
    },
    onError: (e: any) => toast.error(e.message),
  });

  if (isLoading)
    return (
      <div className="space-y-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-2xl" />
        ))}
      </div>
    );

  if (recipesQuery.isError && recipes === undefined) return <D35ReadStatus query={recipesQuery} label="配方" />;

  if (!recipes?.length)
    return (
      <div className="flex flex-col items-center py-16 text-center">
        <BookOpen className="w-10 h-10 mb-3 text-gray-200" />
        <D35ReadStatus query={recipesQuery} label="配方" empty={recipes?.length === 0} />
        <p className="text-[13px] text-gray-400 mb-5">{recipesQuery.isError ? "上次核验未保存配方" : "还没有保存任何配方"}</p>
        <Link href="/p/proj_hzxm2t/diy">
          <button
            className="px-6 py-3 rounded-xl text-[13px] font-semibold text-white active:scale-95 transition-transform"
            style={{ background: "#FF6900" }}
          >
            去 DIY 工坊创建
          </button>
        </Link>
      </div>
    );

  return (
    <div className="space-y-3">
      <D35ReadStatus query={recipesQuery} label="配方" />
      {(recipes ?? []).map((recipe: any) => {
        const ingredients: any[] = (() => {
          try {
            return JSON.parse(recipe.ingredients ?? "[]");
          } catch {
            return [];
          }
        })();
        return (
          <div
            key={recipe.id}
            className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm"
          >
            <div className="flex items-start justify-between gap-3 mb-3">
              <div>
                <h3 className="text-[15px] font-bold text-black">
                  {recipe.name}
                </h3>
                <p className="text-[11px] text-gray-400 mt-0.5">
                  {new Date(recipe.createdAt).toLocaleDateString("zh-CN")} 保存
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link href={`/p/proj_hzxm2t/diy`}>
                  <button
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-white active:scale-95 transition-transform"
                    style={{ background: "#FF6900" }}
                  >
                    <ShoppingCart className="w-3 h-3" />
                    再次购买
                  </button>
                </Link>
                <button
                  onClick={() => deleteMutation.mutate({ id: recipe.id })}
                  className="p-1.5 text-gray-300 active:text-red-500 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
            {ingredients.length > 0 && (
              <div>
                <div className="h-2 rounded-full overflow-hidden flex mb-2">
                  {ingredients.map((ing: any, i: number) => (
                    <div
                      key={i}
                      style={{
                        width: `${ing.percentage}%`,
                        backgroundColor: ing.colorHex ?? "#C8A87A",
                      }}
                    />
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  {ingredients.map((ing: any, i: number) => (
                    <span
                      key={i}
                      className="flex items-center gap-1 text-[11px] text-gray-400"
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: ing.colorHex ?? "#C8A87A" }}
                      />
                      {ing.name} {ing.percentage}%
                    </span>
                  ))}
                </div>
              </div>
            )}
            {recipe.totalPricePerJin && (
              <p
                className="text-[14px] font-bold mt-3"
                style={{ color: "#FF6900" }}
              >
                ¥{Number(recipe.totalPricePerJin).toFixed(2)}
                <span className="text-[11px] font-normal text-gray-400">
                  /斤
                </span>
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ─── 我的收藏 Tab（含喜欢的米 + 我的配方）─────────────────────────────────────
function FavoritesTab() {
  const { isAuthenticated } = useAuth();
  const [, navigate] = useLocation();
  const [subTab, setSubTab] = useState<"rice" | "recipe">("rice");

  // 商品收藏
  const productsQuery = mtrpc.favorite.myList.useQuery(undefined, { enabled: isAuthenticated });
  const { refetch: refetchFavProducts } = productsQuery;
  const favProducts = (productsQuery.data ?? []).filter(
    (item: any) =>
      !/^(yaban|beauty|ziding|jiang|product):/.test(String(item.productKey || ""))
  );
  const toggleFav = mtrpc.favorite.toggle.useMutation({
    onSuccess: () => {
      refetchFavProducts();
      toast.success("已取消收藏");
    },
  });

  // 配方收藏
  const savedQuery = mtrpc.savedRecipes.list.useQuery(undefined, { enabled: isAuthenticated });
  const { data: savedRecipes, isLoading: savedLoading, refetch: refetchSaved } = savedQuery;
  const deleteSaved = mtrpc.savedRecipes.delete.useMutation({
    onSuccess: () => {
      toast.success("已取消斖藏");
      refetchSaved();
    },
    onError: (e: any) => toast.error(e.message),
  });

  // 我的配方（DIY保存）
  const ownRecipesQuery = mtrpc.recipe.list.useQuery(undefined, { enabled: isAuthenticated });
  const { data: myRecipes, isLoading: recipesLoading, refetch: refetchRecipes } = ownRecipesQuery;
  const deleteRecipe = mtrpc.recipe.delete.useMutation({
    onSuccess: () => {
      toast.success("配方已删除");
      refetchRecipes();
    },
    onError: (e: any) => toast.error(e.message),
  });
  const addToCart = mtrpc.cart.addBatch.useMutation({
    onSuccess: () => toast.success("已加入购物车"),
    onError: (e: any) => toast.error(e.message),
  });

  return (
    <div className="space-y-4">
      {/* 子分类切换 */}
      <div className="flex gap-2">
        <button
          onClick={() => setSubTab("rice")}
          className="flex-1 py-2 rounded-xl text-[13px] font-semibold transition-all"
          style={{
            background: subTab === "rice" ? "#FF6900" : "#F0F0F0",
            color: subTab === "rice" ? "#fff" : "#888",
          }}
        >
          ❤️ 喜欢的米
        </button>
        <button
          onClick={() => setSubTab("recipe")}
          className="flex-1 py-2 rounded-xl text-[13px] font-semibold transition-all"
          style={{
            background: subTab === "recipe" ? "#FF6900" : "#F0F0F0",
            color: subTab === "recipe" ? "#fff" : "#888",
          }}
        >
          📝 我的配方
        </button>
      </div>

      {subTab === "rice" && (
        <div className="space-y-4">
          {/* 商品收藏分区 */}
          <div>
            <h3 className="text-[13px] font-bold text-gray-500 mb-2">
              收藏商品
            </h3>
            <D35ReadStatus query={productsQuery} label="收藏商品" empty={favProducts?.length === 0} />
            {favProducts?.length === 0 && !productsQuery.isError ? (
              <div className="bg-white rounded-2xl p-5 text-center">
                <Heart className="w-8 h-8 mb-2 text-gray-200 mx-auto" />
                <p className="text-[12px] text-gray-400">还没有收藏任何商品</p>
              </div>
            ) : (
              <div className="space-y-2">
                {(favProducts ?? []).map((item: any) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl p-3 flex items-center gap-3 shadow-sm"
                  >
                    {item.productImg ? (
                      <MibanImage variant="thumbnail"
                        src={item.productImg}
                        alt={item.productName}
                        className="w-16 h-16 rounded-xl object-cover flex-shrink-0"
                      />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-gray-100 flex items-center justify-center flex-shrink-0">
                        <Heart className="w-6 h-6 text-gray-300" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-bold text-black truncate">
                        {item.productName}
                      </p>
                      <p className="text-[11px] text-gray-400 mt-0.5">
                        {new Date(item.createdAt).toLocaleDateString("zh-CN")}{" "}
                        收藏
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {item.productUrl && (
                        <button
                          onClick={() => navigate(item.productUrl)}
                          className="px-3 py-1.5 rounded-lg text-[11px] font-semibold text-white active:scale-95 transition-transform"
                          style={{ background: "#FF6900" }}
                        >
                          查看
                        </button>
                      )}
                      <button
                        onClick={() =>
                          toggleFav.mutate({
                            productKey: item.productKey,
                            productName: item.productName,
                          })
                        }
                        className="p-1.5 text-red-400 active:text-red-600 transition-colors"
                      >
                        <Heart
                          className="w-4 h-4"
                          style={{ fill: "#FF3B30", color: "#FF3B30" }}
                        />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === "recipe" && (
        <div className="space-y-3">
          {(recipesLoading || savedLoading) && (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-28 rounded-2xl" />
              ))}
            </div>
          )}
          <D35ReadStatus query={ownRecipesQuery} label="本人配方" empty={myRecipes?.length === 0} />
          <D35ReadStatus query={savedQuery} label="收藏配方" empty={savedRecipes?.length === 0} />
          {/* DIY保存的配方 */}
          {(myRecipes ?? []).map((recipe: any) => {
            const ingredients: any[] = (() => {
              try {
                return JSON.parse(recipe.ingredients ?? "[]");
              } catch {
                return [];
              }
            })();
            return (
              <div
                key={recipe.id}
                className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <h3 className="text-[15px] font-bold text-black">
                      {recipe.name}
                    </h3>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      {new Date(recipe.createdAt).toLocaleDateString("zh-CN")}{" "}
                      保存
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => deleteRecipe.mutate({ id: recipe.id })}
                      className="p-1.5 text-gray-300 active:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {ingredients.length > 0 && (
                  <div>
                    <div className="h-2 rounded-full overflow-hidden flex mb-2">
                      {ingredients.map((ing: any, i: number) => (
                        <div
                          key={i}
                          style={{
                            width: `${ing.percentage}%`,
                            backgroundColor: ing.colorHex ?? "#C8A87A",
                          }}
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {ingredients.map((ing: any, i: number) => (
                        <span
                          key={i}
                          className="flex items-center gap-1 text-[11px] text-gray-400"
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{
                              backgroundColor: ing.colorHex ?? "#C8A87A",
                            }}
                          />
                          {ing.name} {ing.percentage}%
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {recipe.totalPricePerJin && (
                  <p
                    className="text-[14px] font-bold mt-3"
                    style={{ color: "#FF6900" }}
                  >
                    ¥{Number(recipe.totalPricePerJin).toFixed(2)}
                    <span className="text-[11px] font-normal text-gray-400">
                      /斤
                    </span>
                  </p>
                )}
              </div>
            );
          })}
          {/* 收藏的配方 */}
          {(savedRecipes ?? []).map((recipe: any) => {
            const items: any[] = (() => {
              try {
                return JSON.parse(recipe.items ?? "[]");
              } catch {
                return [];
              }
            })();
            return (
              <div
                key={recipe.id}
                className="bg-white border border-gray-100 rounded-2xl p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-[15px] font-bold text-black">
                      {recipe.recipeName || "收藏配方"}
                    </h3>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      {new Date(recipe.savedAt).toLocaleDateString("zh-CN")}{" "}
                      收藏
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        if (!items.length) return;
                        addToCart.mutate({
                          recipeName: recipe.recipeName,
                          recipeId: recipe.recipeId,
                          items: items.map((it: any) => ({
                            riceId: it.riceId,
                            riceName: it.riceName,
                            weightJin: it.weightJin ?? 2,
                            pricePerJin: it.pricePerJin ?? 8,
                            ratio: it.ratio ?? 0,
                          })),
                        });
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-[11px] font-semibold text-white active:scale-95 transition-transform"
                      style={{ background: "#FF6900" }}
                    >
                      <ShoppingCart className="w-3 h-3" />
                      加购
                    </button>
                    <button
                      onClick={() => deleteSaved.mutate({ id: recipe.id })}
                      className="p-1.5 text-gray-300 active:text-red-500 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                {items.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {items.map((it: any, i: number) => (
                      <span
                        key={i}
                        className="text-[11px] bg-gray-50 text-gray-500 px-2 py-0.5 rounded-full border border-gray-100"
                      >
                        {it.riceName} {it.ratio}%
                      </span>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          {!ownRecipesQuery.isError && !savedQuery.isError && myRecipes !== undefined && savedRecipes !== undefined &&
            !recipesLoading &&
            !savedLoading &&
            !myRecipes?.length &&
            !savedRecipes?.length && (
              <div className="flex flex-col items-center py-16 text-center">
                <BookOpen className="w-10 h-10 mb-3 text-gray-200" />
                <p className="text-[13px] text-gray-400 mb-5">
                  还没有保存任何配方
                </p>
              </div>
            )}
        </div>
      )}
    </div>
  );
}

// ─── 我的钱包 Tab ─────────────────────────────────────────────────────────────
// ─── 我的售后 Tab ─────────────────────────────────────────────────────────────
function MyAftersaleTab() {
  return <div className="space-y-4"><D05ProblemsPanel /><D05CasesIndex /><MibanAftersalePanel mode="buyer" /></div>;
}

function TeamTab() {
  const { data: stats, isLoading: statsLoading } =
    mtrpc.agent.myMonthlyStats.useQuery();
  const { data: commissions, isLoading: commissionsLoading } =
    mtrpc.agent.myCommissions.useQuery();
  const { data: referrals, isLoading: referralsLoading } =
    mtrpc.agent.myReferrals.useQuery();
  const { data: inviteInfo } = mtrpc.invite.getMyInviteInfo.useQuery();

  // 邀请链接统一使用当前访问域名，避免旧数据里的 www 域名导致 iPhone 主屏幕 App 跳出到 Safari
  const inviteLink = inviteInfo?.inviteCode
    ? `${typeof window !== "undefined" ? window.location.origin : "https://jiangyuchen.cn"}/login?invite=${inviteInfo.inviteCode}`
    : "";

  function copyLink() {
    if (!inviteLink) return;
    navigator.clipboard
      .writeText(inviteLink)
      .then(() => toast.success("邀请链接已复制"));
  }

  return (
    <div className="space-y-4">
      {/* 本月收益统计 */}
      {statsLoading ? (
        <div className="grid grid-cols-2 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-20 rounded-2xl" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <div
            className="rounded-2xl p-4 text-white"
            style={{ background: "#FF6900" }}
          >
            <p className="text-[11px] text-white/70 mb-1">本月总佣金</p>
            <p className="text-[22px] font-bold">
              ¥{Number(stats?.totalCommission ?? 0).toFixed(2)}
            </p>
          </div>
          <div className="rounded-2xl p-4 bg-white border border-gray-100">
            <p className="text-[11px] text-gray-400 mb-1">待结算</p>
            <p className="text-[22px] font-bold text-amber-500">
              ¥{Number(stats?.pendingCommission ?? 0).toFixed(2)}
            </p>
            <p className="text-[10px] text-gray-300 mt-0.5">订单完成后结算</p>
          </div>
          <div className="rounded-2xl p-4 bg-white border border-gray-100">
            <p className="text-[11px] text-gray-400 mb-1">已结算</p>
            <p className="text-[22px] font-bold text-green-500">
              ¥{Number(stats?.settledCommission ?? 0).toFixed(2)}
            </p>
          </div>
          <div className="rounded-2xl p-4 bg-white border border-gray-100">
            <p className="text-[11px] text-gray-400 mb-1">本月订单数</p>
            <p className="text-[22px] font-bold text-gray-800">
              {stats?.orderCount ?? 0}
              <span className="text-[13px] font-normal text-gray-400 ml-1">
                单
              </span>
            </p>
          </div>
        </div>
      )}

      {/* 邀请码 */}
      <div className="bg-white border border-gray-100 rounded-2xl p-4">
        <div className="flex items-start gap-4 mb-3">
          {/* 二维码 - 前端直接生成，无需后端请求 */}
          <div className="flex-shrink-0">
            {inviteLink ? (
              <div className="w-20 h-20 rounded-xl border border-gray-100 overflow-hidden p-1 bg-white">
                <QRCodeSVG value={inviteLink} size={68} level="M" />
              </div>
            ) : (
              <div className="w-20 h-20 rounded-xl bg-gray-100 flex items-center justify-center">
                <Skeleton className="w-20 h-20 rounded-xl" />
              </div>
            )}
          </div>
          {/* 邀请码 + 人数 */}
          <div className="flex-1 min-w-0">
            <p className="text-[11px] text-gray-400 mb-1">我的邀请码</p>
            <p
              className="text-[26px] font-mono font-bold tracking-[0.2em] leading-none mb-2"
              style={{ color: "#FF6900" }}
            >
              {inviteInfo?.inviteCode ?? "——"}
            </p>
            <div className="flex items-center gap-1 text-[11px] text-gray-400">
              <Users className="w-3.5 h-3.5" />
              已推荐{" "}
              <span className="font-semibold text-gray-700">
                {inviteInfo?.inviteCount ?? 0}
              </span>{" "}
              人
            </div>
          </div>
        </div>
        <div className="bg-gray-50 rounded-xl px-3 py-2 flex items-center gap-2">
          <p className="text-[11px] text-gray-400 flex-1 truncate">
            {inviteLink || "生成中…"}
          </p>
          <button
            onClick={copyLink}
            className="flex items-center gap-1 text-[12px] font-semibold flex-shrink-0 active:scale-95 transition-transform"
            style={{ color: "#FF6900" }}
          >
            <Copy className="w-3.5 h-3.5" />
            复制链接
          </button>
        </div>
      </div>

      {/* 推荐用户列表 */}
      <div>
        <h3 className="text-[13px] font-semibold text-gray-700 mb-3">
          推荐用户 {referrals ? `(${referrals.length})` : ""}
        </h3>
        {referralsLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : !referrals?.length ? (
          <div className="text-center py-8 text-gray-300 text-[12px]">
            暂无推荐用户
          </div>
        ) : (
          <div className="space-y-2">
            {referrals.map((u: any) => (
              <div
                key={u.id}
                className="bg-white border border-gray-100 rounded-xl px-4 py-3 flex items-center gap-3"
              >
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 text-white text-sm font-bold"
                  style={{ background: "#FF6900" }}
                >
                  {(u.name ?? "用").slice(0, 1)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-medium text-gray-800 truncate">
                    {u.name ?? "匿名用户"}
                  </p>
                  <p className="text-[11px] text-gray-400">
                    {u.createdAt
                      ? new Date(u.createdAt).toLocaleDateString("zh-CN")
                      : ""}{" "}
                    加入
                  </p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-[11px] text-gray-400">已推荐</p>
                  <p className="text-[13px] font-medium text-gray-600">
                    {u.inviteCount} 人
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 佣金明细 */}
      <div>
        <h3 className="text-[13px] font-semibold text-gray-700 mb-3">
          佣金明细 {commissions ? `(${commissions.length})` : ""}
        </h3>
        {commissionsLoading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-16 rounded-xl" />
            ))}
          </div>
        ) : !commissions?.length ? (
          <div className="text-center py-8 text-gray-300 text-[12px]">
            暂无佣金记录
          </div>
        ) : (
          <div className="space-y-2">
            {commissions.map((c: any) => (
              <div
                key={c.id}
                className="bg-white border border-gray-100 rounded-xl px-4 py-3"
              >
                <div className="flex items-center justify-between mb-1">
                  <p className="text-[12px] text-gray-400 font-mono">
                    {c.orderNo}
                  </p>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                      c.status === "settled"
                        ? "bg-green-50 text-green-600"
                        : c.status === "cancelled"
                          ? "bg-red-50 text-red-500"
                          : "bg-amber-50 text-amber-600"
                    }`}
                  >
                    {c.status === "settled"
                      ? "已结算"
                      : c.status === "cancelled"
                        ? "已取消"
                        : "待结算"}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <p className="text-[11px] text-gray-400">
                    订单 ¥{Number(c.orderAmount).toFixed(2)} · 比例{" "}
                    {(Number(c.commissionRate) * 100).toFixed(1)}%
                  </p>
                  <p
                    className="text-[15px] font-bold"
                    style={{ color: "#FF6900" }}
                  >
                    +¥{Number(c.commissionAmount).toFixed(2)}
                  </p>
                </div>
                <p className="text-[10px] text-gray-300 mt-1">
                  {new Date(c.createdAt).toLocaleDateString("zh-CN")}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── 主页面 ───────────────────────────────────────────────────────────────────
type TabKey =
  | "orders"
  | "recipes"
  | "favorites"
  | "team"
  | "address"
  | "aftersale"
  | "notifications";

export default function MyOrders() {
  const { isAuthenticated, user } = useAuth();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const requestedTab = new URLSearchParams(search).get("tab");
  const initialTab = (requestedTab === "wallet" ? "orders" : requestedTab as TabKey) || "orders";
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  const [notificationFocus, setNotificationFocus] = useState<{ actorId: number; orderId: number } | null>(null);
  const requestedOrderId = Number(new URLSearchParams(search).get("orderId") || 0);
  const [urlFocusOrderId, setUrlFocusOrderId] = useState<number | undefined>(
    Number.isSafeInteger(requestedOrderId) && requestedOrderId > 0 ? requestedOrderId : undefined
  );
  useEffect(() => {
    const id = Number(new URLSearchParams(search).get("orderId") || 0);
    if (Number.isSafeInteger(id) && id > 0) setUrlFocusOrderId(id);
  }, [search]);
  const focusedOrderId = notificationFocus?.actorId === user?.id ? notificationFocus?.orderId : urlFocusOrderId;
  // 钱包已独立，兼容以前的收藏链接与充值回跳。
  useEffect(() => {
    if (requestedTab === "wallet") setLocation("/p/proj_hzxm2t/wallet", { replace: true });
  }, [requestedTab, setLocation]);
  // 是否显示团队业绩 Tab（业务员/团队长/管理员）
  const showTeamTab =
    (user as any)?.mibanRole === "parent" ||
    (user as any)?.username === "jiang";
  const isAdmin = (user as any)?.username === "jiang";

  if (!isAuthenticated) {
    return (
      <div className="bg-white min-h-screen flex flex-col items-center justify-center px-6 text-center">
        <div
          className="w-16 h-16 rounded-2xl flex items-center justify-center mb-5"
          style={{ background: "#FF6900" }}
        >
          <User className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-[22px] font-bold text-black mb-2">我的</h1>
        <p className="text-[13px] text-gray-400 mb-8">
          登录后查看订单、配方等信息
        </p>
        <button
          onClick={() =>
            (window.location.href = `/login?from=${encodeURIComponent(window.location.pathname)}`)
          }
          className="flex items-center gap-2 px-8 py-3 rounded-xl text-[14px] font-semibold text-white active:scale-95 transition-transform"
          style={{ background: "#FF6900" }}
        >
          <User className="w-4 h-4" />
          登录后查看
        </button>
      </div>
    );
  }

  const tabs: Array<{ key: TabKey; label: string; icon: React.ReactNode }> = [
    { key: "orders", label: "订单", icon: <Package className="w-4 h-4" /> },
    { key: "favorites", label: "收藏", icon: <Heart className="w-4 h-4" /> },
    ...(showTeamTab
      ? [
          {
            key: "team" as TabKey,
            label: "团队",
            icon: <Users className="w-4 h-4" />,
          },
        ]
      : []),
    {
      key: "aftersale" as TabKey,
      label: "售后",
      icon: <ShoppingCart className="w-4 h-4" />,
    },
    { key: "notifications", label: "消息", icon: <Bell className="w-4 h-4" /> },
    {
      key: "address" as TabKey,
      label: "地址",
      icon: <MapPin className="w-4 h-4" />,
    },
  ];

  return (
    <div className="bg-[#F8F6F3] min-h-screen">
      {/* Tab 导航 */}
      <div className="bg-white px-4 pt-3 pb-3 border-b border-gray-100">
        <div className="flex gap-1 bg-gray-100 rounded-xl p-1">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className="flex-1 flex flex-col items-center gap-0.5 py-2 rounded-lg text-[11px] font-semibold transition-all"
              style={{
                background: activeTab === tab.key ? "#fff" : "transparent",
                color: activeTab === tab.key ? "#FF6900" : "#888",
                boxShadow:
                  activeTab === tab.key ? "0 1px 4px rgba(0,0,0,0.08)" : "none",
              }}
            >
              {tab.icon}
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Tab 内容 */}
      <div className="px-4 py-4 pb-24">
        <MyBenefits />
        {activeTab === "orders" && <OrdersTab key={`buyer-orders:${user?.id}:${focusedOrderId ?? "all"}`} focusedOrderId={focusedOrderId} onClearFocus={() => {
          setNotificationFocus(null);
          setUrlFocusOrderId(undefined);
          setLocation("/p/proj_hzxm2t/my-orders", { replace: true });
        }} />}
        {activeTab === "favorites" && <FavoritesTab />}
        {activeTab === "team" && showTeamTab && <TeamTab />}
        {activeTab === "aftersale" && <MyAftersaleTab key={`d05-my-cases:${user?.id}`} />}
        {activeTab === "notifications" && <MibanNotificationInbox key={`buyer-notifications:${user?.id}`} mode="self" actorId={user?.id ?? null} ready={isAuthenticated && !!user?.id} onNavigate={link => { const focus = resolveMibanOperationFocus(link, "self"); if (!focus || !isAuthenticated || !user?.id) return; setNotificationFocus({ actorId: user.id, orderId: focus.orderId }); setActiveTab("orders"); }} />}
        {activeTab === "address" && <AddressBook mode="manage" />}
      </div>
    </div>
  );
}
