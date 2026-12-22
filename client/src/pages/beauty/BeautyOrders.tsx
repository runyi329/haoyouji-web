/**
 * 奢贝美容院 - 我的订单
 * 路径: /beauty/orders
 * 与统一订单中心同一状态：待发货 / 已发货 / 已完成 / 已取消；已付款未发货可取消（原币退回钱包）。
 * 已付款未发货的订单由用户申请撤销，门店同意后原币退回钱包并回补库存。
 */
import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useLocation, useSearch } from "wouter";
import { Package, Truck } from "lucide-react";
import { toast } from "sonner";
import { BEAUTY_UI, BeautyPrimaryButton, BeautyShopTopBar, beautyCny, beautySkuLine } from "./beauty-shop-ui";

type OrderItem = {
  productName: string;
  skuName: string;
  imageUrl: string;
  qty: number;
  priceCny: number;
  subtotalCny: number;
};
type Order = {
  id: number;
  orderNo: string;
  status: string;
  statusLabel: string;
  totalCny: number;
  totalUsdt: string | null;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  buyerNote: string;
  trackingNo: string;
  trackingCompany: string;
  cancelReason: string;
  refundReason: string;
  createdAt: string | Date;
  items: OrderItem[];
  walletPayments: Array<{ assetCode: string; amount: string; cnyValue: string; refunded: boolean }>;
};

const FILTERS = [
  { key: "all", label: "全部" },
  { key: "paid", label: "待发货" },
  { key: "refund_requested", label: "撤销申请" },
  { key: "shipped", label: "已发货" },
  { key: "completed", label: "已完成" },
  { key: "cancelled", label: "已取消" },
];
const FILTER_KEYS = new Set(FILTERS.map((item) => item.key));

function formatTime(value: string | Date | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function assetLabel(code: string) {
  return code === "CNY" ? "人民币余额" : code;
}

export default function BeautyOrders() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const submitted = useMemo(() => new URLSearchParams(search).get("submitted") || "", [search]);
  const initialFilter = useMemo(() => {
    const status = new URLSearchParams(search).get("status") || "all";
    return FILTER_KEYS.has(status) ? status : "all";
  }, [search]);
  const utils = trpc.useUtils();
  const ordersQuery = trpc.beauty.shop.order.myOrders.useQuery();
  const [filter, setFilter] = useState(initialFilter);
  const [confirming, setConfirming] = useState<{ id: number; action: "cancel" | "delete" } | null>(null);
  const [requesting, setRequesting] = useState<{ id: number; reason: string } | null>(null);

  const orders = (ordersQuery.data ?? []) as Order[];
  const filtered = filter === "all" ? orders : orders.filter((order) => order.status === filter);

  const refresh = () => utils.beauty.shop.order.myOrders.invalidate();
  const cancelOrder = trpc.beauty.shop.order.cancel.useMutation({
    onSuccess: () => { refresh(); toast.success("订单已取消，款项已原路退回钱包"); },
    onError: (err) => toast.error(err.message || "取消失败"),
  });
  const deleteOrder = trpc.beauty.shop.order.delete.useMutation({
    onSuccess: () => { refresh(); toast.success("订单已删除"); },
    onError: (err) => toast.error(err.message || "删除失败"),
  });
  const requestCancel = trpc.beauty.shop.order.requestCancel.useMutation({
    onSuccess: () => { refresh(); setRequesting(null); toast.success("撤销申请已提交，门店处理后将原路退款"); },
    onError: (err) => toast.error(err.message || "提交失败"),
  });
  const completeOrder = trpc.beauty.shop.order.complete.useMutation({
    onSuccess: () => { refresh(); toast.success("已确认完成"); },
    onError: (err) => toast.error(err.message || "操作失败"),
  });

  const statusColor = (status: string) =>
    status === "cancelled" ? BEAUTY_UI.faint : status === "completed" ? BEAUTY_UI.sub : status === "refund_requested" ? BEAUTY_UI.gold : BEAUTY_UI.accent;

  return (
    <div className="min-h-screen pb-16" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <BeautyShopTopBar title="我的订单" subtitle="ORDERS" onBack={() => navigate("/beauty/profile")} />

      {submitted ? (
        <div className="mx-auto mt-3 max-w-lg px-3">
          <div className="bg-white px-4 py-3.5" style={{ borderLeft: `3px solid ${BEAUTY_UI.gold}` }}>
            <p className="text-[13px] font-semibold">支付成功</p>
            <p className="mt-0.5 text-[12px]" style={{ color: BEAUTY_UI.sub }}>订单号 {submitted}，门店备货后将尽快发货。</p>
          </div>
        </div>
      ) : null}

      <div className="sticky top-12 z-20" style={{ background: BEAUTY_UI.bg }}>
        <div className="scrollbar-hide mx-auto flex max-w-lg gap-4 overflow-x-auto border-b px-4" style={{ borderColor: BEAUTY_UI.line }}>
          {FILTERS.map((item) => {
            const active = filter === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                className="shrink-0 border-b-2 py-2.5 text-[13px] transition-colors"
                style={{
                  borderColor: active ? BEAUTY_UI.ink : "transparent",
                  color: active ? BEAUTY_UI.ink : BEAUTY_UI.faint,
                  fontWeight: active ? 600 : 400,
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mx-auto max-w-lg space-y-3 px-3 pt-3">
        {ordersQuery.isLoading ? (
          <div className="py-16 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>加载中...</div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center py-20">
            <Package className="h-12 w-12" strokeWidth={1} style={{ color: "#D6CFC6" }} />
            <p className="mt-3 text-[13px]" style={{ color: BEAUTY_UI.faint }}>暂无订单</p>
            <div className="mt-5 w-40">
              <BeautyPrimaryButton variant="ghost" onClick={() => navigate("/beauty/shop")}>去挑选商品</BeautyPrimaryButton>
            </div>
          </div>
        ) : (
          filtered.map((order) => {
            const isConfirming = confirming?.id === order.id;
            return (
              <div key={order.id} className="bg-white">
                <div className="flex items-center justify-between px-4 pt-3.5 text-[12px]">
                  <span className="truncate pr-2" style={{ color: BEAUTY_UI.sub }}>{formatTime(order.createdAt)}</span>
                  <span className="shrink-0 font-semibold" style={{ color: statusColor(order.status) }}>{order.statusLabel}</span>
                </div>
                <div className="mt-2 divide-y px-4" style={{ borderColor: BEAUTY_UI.line }}>
                  {order.items.map((item, index) => (
                    <div key={`${order.id}-${index}`} className="flex gap-3 py-2.5">
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-md" style={{ background: "#F1EEE9" }}>
                        {item.imageUrl ? <img src={item.imageUrl} alt={item.productName} className="h-full w-full object-cover" /> : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-1 text-[13px] font-medium">{item.productName}</p>
                        {beautySkuLine(item) ? <p className="mt-0.5 line-clamp-1 text-[11px]" style={{ color: BEAUTY_UI.faint }}>{beautySkuLine(item)}</p> : null}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-[13px] font-semibold">{beautyCny(item.priceCny)}</p>
                        <p className="text-[11px]" style={{ color: BEAUTY_UI.faint }}>× {item.qty}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="px-4 pb-3 pt-2.5" style={{ borderTop: `1px solid ${BEAUTY_UI.line}` }}>
                  <div className="flex justify-between text-[12px]" style={{ color: BEAUTY_UI.sub }}>
                    <span className="truncate pr-3">订单号 {order.orderNo}</span>
                    <span className="shrink-0">
                      合计 <b style={{ color: BEAUTY_UI.ink }}>{beautyCny(order.totalCny)}</b>
                    </span>
                  </div>
                  {order.walletPayments.length ? (
                    <div className="mt-1 text-[11px]" style={{ color: BEAUTY_UI.faint }}>
                      {order.walletPayments.map((payment) => (
                        <div key={payment.assetCode}>
                          钱包支付 {assetLabel(payment.assetCode)} {payment.amount}{payment.refunded ? "（已退回）" : ""}
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {order.trackingNo ? (
                    <div className="mt-2 flex items-center gap-1.5 text-[12px]" style={{ color: BEAUTY_UI.ink }}>
                      <Truck className="h-3.5 w-3.5" strokeWidth={1.4} />
                      {order.trackingCompany ? `${order.trackingCompany} ` : ""}{order.trackingNo}
                    </div>
                  ) : null}
                  {order.status === "cancelled" && (order.refundReason || order.cancelReason) ? (
                    <div className="mt-1.5 text-[11px]" style={{ color: BEAUTY_UI.faint }}>
                      {order.refundReason ? `撤销原因：${order.refundReason}` : `取消原因：${order.cancelReason}`}
                    </div>
                  ) : null}
                  {order.status === "cancelled" && order.refundReason && order.refundAdminNote ? (
                    <div className="mt-1 text-[11px]" style={{ color: BEAUTY_UI.faint }}>门店备注：{order.refundAdminNote}</div>
                  ) : null}
                  {order.status === "refund_requested" ? (
                    <div className="mt-1.5 text-[11px]" style={{ color: BEAUTY_UI.gold }}>
                      撤销申请{order.refundReason ? `：${order.refundReason}` : ""} · 门店处理后将原路退回钱包
                    </div>
                  ) : null}
                  {order.buyerNote ? (
                    <div className="mt-1.5 text-[11px]" style={{ color: BEAUTY_UI.faint }}>备注：{order.buyerNote}</div>
                  ) : null}
                </div>
                {requesting?.id === order.id ? (
                  <div className="space-y-2 border-t px-4 py-3" style={{ borderColor: BEAUTY_UI.line }}>
                    <p className="text-[12px]" style={{ color: BEAUTY_UI.sub }}>填写撤销原因，门店处理后将原币退回钱包</p>
                    <input
                      className="h-9 w-full border px-3 text-[13px] outline-none"
                      style={{ borderColor: BEAUTY_UI.line, background: "#FBF9F7", color: BEAUTY_UI.ink }}
                      maxLength={300}
                      placeholder="例如：临时取消，暂不需要"
                      value={requesting.reason}
                      onChange={(e) => setRequesting({ id: order.id, reason: e.target.value })}
                    />
                    <div className="flex justify-end gap-2">
                      <button type="button" className="px-3 py-1.5 text-[13px]" style={{ color: BEAUTY_UI.faint }} onClick={() => setRequesting(null)}>再想想</button>
                      <button
                        type="button"
                        className="px-4 py-1.5 text-[13px] font-semibold text-white disabled:opacity-60"
                        style={{ background: BEAUTY_UI.accent }}
                        disabled={requestCancel.isPending || requesting.reason.trim().length < 2}
                        onClick={() => requestCancel.mutate({ id: order.id, reason: requesting.reason.trim() })}
                      >
                        提交申请
                      </button>
                    </div>
                  </div>
                ) : (order.status === "paid" || order.status === "refund_requested" || order.status === "shipped" || order.status === "cancelled") ? (
                  <div className="flex justify-end gap-2 border-t px-4 py-3" style={{ borderColor: BEAUTY_UI.line }}>
                    {isConfirming ? (
                      <>
                        <span className="mr-auto self-center text-[12px]" style={{ color: BEAUTY_UI.sub }}>
                          {confirming.action === "cancel" ? "确认取消并原路退款？" : "确认删除此订单？"}
                        </span>
                        <button type="button" className="px-3 text-[13px]" style={{ color: BEAUTY_UI.faint }} onClick={() => setConfirming(null)}>再想想</button>
                        <button
                          type="button"
                          className="px-4 py-1.5 text-[13px] font-semibold text-white"
                          style={{ background: BEAUTY_UI.accent }}
                          disabled={cancelOrder.isPending || deleteOrder.isPending}
                          onClick={() => {
                            if (confirming.action === "cancel") cancelOrder.mutate({ id: order.id });
                            else deleteOrder.mutate({ id: order.id });
                            setConfirming(null);
                          }}
                        >
                          确认
                        </button>
                      </>
                    ) : (
                      <>
                        {order.status === "paid" ? (
                          <button
                            type="button"
                            className="px-4 py-1.5 text-[13px] font-medium"
                            style={{ borderColor: BEAUTY_UI.accent, color: BEAUTY_UI.accent }}
                            onClick={() => setRequesting({ id: order.id, reason: "" })}
                          >
                            申请撤销
                          </button>
                        ) : null}
                        {order.status === "shipped" ? (
                          <button
                            type="button"
                            className="px-4 py-1.5 text-[13px] font-semibold text-white"
                            style={{ background: BEAUTY_UI.ink }}
                            disabled={completeOrder.isPending}
                            onClick={() => completeOrder.mutate({ id: order.id })}
                          >
                            确认完成
                          </button>
                        ) : null}
                        {order.status === "cancelled" ? (
                          <button
                            type="button"
                            className="border px-4 py-1.5 text-[13px] font-medium"
                            style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }}
                            onClick={() => setConfirming({ id: order.id, action: "delete" })}
                          >
                            删除订单
                          </button>
                        ) : null}
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
