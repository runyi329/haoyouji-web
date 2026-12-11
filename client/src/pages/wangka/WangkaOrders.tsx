import { useRef, useState } from "react";
import { useLocation } from "wouter";
import { Check, Copy, ImagePlus, Loader2, MapPin, Phone, RotateCcw, Truck, User } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { BottomNav, Button, EmptyState, Loading, PageShell, TopBar } from "./WangkaUi";
import { compressPetImage, formatDate, money, ORDER_STATUS_META, WK, wkPath } from "./wangka-theme";
import { WangkaOrderSuccessNotice } from "./WangkaOrderSuccessNotice";
import { WangkaRefundSheet } from "./WangkaRefundSheet";
import { getMibanOrderWalletPaymentSummary } from "../../../../shared/miban-wallet-payment";

const STATUS_TABS = [
  { key: "all", label: "全部" },
  { key: "pending_payment", label: "待付款" },
  { key: "proof_submitted", label: "待确认" },
  { key: "paid", label: "待发货" },
  { key: "refund_requested", label: "取消" },
  { key: "shipped", label: "已发货" },
  { key: "completed", label: "已完成" },
  { key: "cancelled", label: "已取消" },
  { key: "revoked", label: "已撤销" },
];

function StatusPill({ status }: { status: string }) {
  const meta = ORDER_STATUS_META[status] || { label: status, color: WK.muted, bg: "#F3F0F1" };
  return (
    <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: meta.bg, color: meta.color }}>
      {meta.label}
    </span>
  );
}

function orderHasPaymentEvidence(order: any): boolean {
  const payments = Array.isArray(order?.walletPayments) ? order.walletPayments : [];
  return Boolean(order?.paidAt) || Boolean(order?.hasPaymentProof) || payments.length > 0;
}

function refundStatusLabel(order: any): string {
  const status = String(order?.refundStatus || "");
  if (status === "refunded") return "已退款";
  if (status === "not_required") return "无需退款";
  if (status === "pending") return "退款处理中";
  if (["cancelled", "revoked"].includes(String(order?.status || "")) && !orderHasPaymentEvidence(order)) return "无需退款";
  return ["cancelled", "revoked"].includes(String(order?.status || "")) ? "退款未登记" : "未退款";
}

function refundMethodLabel(method: unknown, order?: any): string {
  const key = String(method || "");
  if (key === "wallet") return "旺咔钱包原币退回";
  if (key === "offline") return "线下原路退款";
  if (key === "mixed") return "钱包退回 + 线下退款";
  if (key === "none") return "无";
  if (!key && order && ["cancelled", "revoked"].includes(String(order?.status || "")) && !orderHasPaymentEvidence(order)) return "无";
  return "未登记";
}

export function WangkaOrdersPage() {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const [status, setStatus] = useState("all");
  const [refundOrder, setRefundOrder] = useState<any | null>(null);
  const orders = trpc.wangka.orders.my.useQuery(undefined, { retry: 1, refetchOnWindowFocus: true });
  const list = (orders.data || []).filter((order) => status === "all" || order.status === status);
  const cancel = trpc.wangka.orders.cancel.useMutation({
    onSuccess: () => {
      toast.success("订单已取消");
      utils.wangka.orders.my.invalidate();
    },
    onError: (error) => toast.error(error.message || "取消失败"),
  });
  const requestRefund = trpc.wangka.orders.requestRefund.useMutation({
    onSuccess: () => {
      toast.success("取消申请已提交，等待商家处理");
      setRefundOrder(null);
      utils.wangka.orders.my.invalidate();
    },
    onError: (error) => toast.error(error.message || "取消申请提交失败"),
  });

  return (
    <PageShell className="pb-[86px]">
      <TopBar title="我的订单" back={() => navigate(wkPath("/me"))} />
      <div className="flex gap-2 overflow-x-auto px-4 py-3">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setStatus(tab.key)}
            className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold"
            style={{
              background: status === tab.key ? WK.ink : "#FFFFFF",
              color: status === tab.key ? "#FFFFFF" : WK.muted,
              border: `1px solid ${status === tab.key ? WK.ink : WK.line}`,
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>
      <main className="space-y-2.5 px-4">
        {orders.isLoading ? (
          <Loading text="正在读取订单…" />
        ) : list.length === 0 ? (
          <EmptyState title="还没有订单" description="去商城挑一罐旺咔主食罐，给毛孩子准备一餐。" action={<Button onClick={() => navigate(wkPath())}>去逛逛</Button>} />
        ) : (
          list.map((order) => (
            <div
              key={order.id}
              role="button"
              tabIndex={0}
              onClick={() => navigate(wkPath(`/orders/${order.id}`))}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  navigate(wkPath(`/orders/${order.id}`));
                }
              }}
              className="w-full cursor-pointer rounded-[22px] p-4 text-left active:scale-[0.99]"
              style={{ background: WK.paper }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px]" style={{ color: WK.muted }}>{order.orderNo}</span>
                <StatusPill status={order.status} />
              </div>
              <div className="mt-3 flex gap-2 overflow-hidden">
                {order.items.slice(0, 3).map((item: any) => (
                  <img key={item.id} src={item.imageUrl} alt="" className="h-14 w-14 rounded-xl object-cover" style={{ background: WK.primarySoft }} />
                ))}
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold" style={{ color: WK.ink }}>{order.items[0]?.name || "旺咔商品"}</div>
                  <div className="mt-1 text-[10px]" style={{ color: WK.muted }}>{formatDate(order.createdAt, true)} · 共 {order.items.reduce((sum: number, item: any) => sum + item.qty, 0)} 件</div>
                </div>
                <div className="text-right">
                  <div className="text-[16px] font-black" style={{ color: WK.primary }}>{money(order.totalCny)}</div>
                </div>
              </div>
              {["proof_submitted", "paid"].includes(order.status) ? (
                <div className="mt-3 flex items-center justify-between gap-2 border-t pt-3" style={{ borderColor: WK.line }}>
                  <span className="text-[10px]" style={{ color: WK.subtle }}>发货前可申请取消，由商家审核</span>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      setRefundOrder(order);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold"
                    style={{ background: WK.warningSoft, color: WK.warning }}
                  >
                    <RotateCcw size={12} /> 申请取消
                  </button>
                </div>
              ) : order.status === "pending_payment" ? (
                <div className="mt-3 flex justify-end border-t pt-3" style={{ borderColor: WK.line }}>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      if (window.confirm("确定取消这笔未付款订单吗？")) cancel.mutate({ id: order.id });
                    }}
                    className="rounded-full px-3 py-1.5 text-[11px] font-semibold"
                    style={{ background: WK.canvas, color: WK.muted }}
                  >
                    取消订单
                  </button>
                </div>
              ) : order.status === "refund_requested" ? (
                <div className="mt-3 border-t pt-3 text-[10px]" style={{ borderColor: WK.line, color: WK.warning }}>
                  取消申请处理中，请耐心等待商家审核
                </div>
              ) : null}
            </div>
          ))
        )}
      </main>
      {refundOrder ? (
        <WangkaRefundSheet
          orderNo={refundOrder.orderNo}
          totalCny={refundOrder.totalCny}
          submitting={requestRefund.isPending}
          onClose={() => setRefundOrder(null)}
          onSubmit={(reason) => requestRefund.mutate({ id: refundOrder.id, reason })}
        />
      ) : null}
      <BottomNav active="orders" />
    </PageShell>
  );
}

export function WangkaOrderDetailPage({ orderId, justSubmitted = false }: { orderId: number; justSubmitted?: boolean }) {
  const [, navigate] = useLocation();
  const fileRef = useRef<HTMLInputElement>(null);
  const utils = trpc.useUtils();
  const detail = trpc.wangka.orders.detail.useQuery({ id: orderId }, { enabled: Number.isFinite(orderId) && orderId > 0, retry: 1 });
  const storeSettings = trpc.wangka.storeSettings.useQuery(undefined, { retry: 1 });
  const [uploading, setUploading] = useState(false);
  const [note, setNote] = useState("");

  const submitProof = trpc.wangka.orders.submitProof.useMutation({
    onSuccess: () => {
      toast.success("付款凭证已上传，等待管理员确认");
      setUploading(false);
      utils.wangka.orders.detail.invalidate({ id: orderId });
      utils.wangka.orders.my.invalidate();
    },
    onError: (error) => {
      toast.error(error.message || "上传失败");
      setUploading(false);
    },
  });

  const chooseProof = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast.error("请选择图片文件");
    if (file.size > 10 * 1024 * 1024) return toast.error("图片不能超过 10MB");
    try {
      setUploading(true);
      const imageData = await compressPetImage(file, 1400, 0.9);
      submitProof.mutate({ id: orderId, imageData, note: note.trim() });
    } catch (error: any) {
      toast.error(error?.message || "图片处理失败");
      setUploading(false);
    }
  };

  const order = detail.data;
  const meta = order ? ORDER_STATUS_META[order.status] : null;
  const walletSummary = order ? getMibanOrderWalletPaymentSummary(order) : null;

  return (
    <PageShell className="pb-10">
      <TopBar title="订单详情" back={() => navigate(wkPath("/orders"))} />
      {detail.isLoading ? (
        <Loading text="正在读取订单…" />
      ) : !order ? (
        <EmptyState title="订单不存在" />
      ) : (
        <main className="space-y-3 px-4 pt-3">
          {justSubmitted ? (
            <WangkaOrderSuccessNotice
              orderNo={order.orderNo}
              totalCny={order.totalCny}
              paid={Boolean(order.paidAt)}
              walletSummary={walletSummary}
            />
          ) : null}
          {order.status === "refund_requested" ? (
            <div className="rounded-[22px] p-4" style={{ background: WK.warningSoft, border: `1px solid ${WK.warning}33` }}>
              <div className="flex items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white" style={{ background: WK.warning }}>
                  <RotateCcw size={20} />
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-[15px] font-black" style={{ color: WK.ink }}>取消申请已提交</h2>
                  <p className="mt-1 text-[11px] leading-5" style={{ color: WK.text }}>商家正在审核，处理前订单不会发货；审核通过后款项会原路退回。</p>
                  {order.refundReason ? <p className="mt-1 text-[10px] leading-5" style={{ color: WK.muted }}>申请原因：{order.refundReason}</p> : null}
                  {order.refundRequestedAt ? <p className="mt-0.5 text-[10px]" style={{ color: WK.subtle }}>申请时间：{formatDate(order.refundRequestedAt, true)}</p> : null}
                </div>
              </div>
            </div>
          ) : null}
          {["cancelled", "revoked"].includes(order.status) ? (
            <div className="rounded-[22px] p-4" style={{ background: order.status === "revoked" ? WK.dangerSoft : WK.canvas, border: `1px solid ${order.status === "revoked" ? WK.danger : WK.line}` }}>
              <h2 className="text-[14px] font-black" style={{ color: order.status === "revoked" ? WK.danger : WK.ink }}>
                {order.status === "revoked" ? "订单已撤销" : "订单已取消"}
              </h2>
              <div className="mt-2 space-y-1 text-[11px]" style={{ color: WK.text }}>
                <div>退款状态：{refundStatusLabel(order)}</div>
                <div>退款方式：{refundMethodLabel(order.refundMethod, order)}</div>
                {Number(order.refundAmountCny || 0) > 0 ? <div>退款金额：{money(order.refundAmountCny)}</div> : null}
                {order.refundedAt ? <div>退款时间：{formatDate(order.refundedAt, true)}</div> : null}
                {order.refundNote ? <div>退款备注：{order.refundNote}</div> : null}
              </div>
            </div>
          ) : null}
          <div className="rounded-[22px] p-4" style={{ background: WK.ink }}>
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-semibold" style={{ color: "rgba(255,255,255,0.7)" }}>{order.orderNo}</span>
              <span className="rounded-full px-2 py-0.5 text-[10px] font-bold" style={{ background: meta?.bg, color: meta?.color }}>{order.statusLabel}</span>
            </div>
            <div className="mt-3 text-[26px] font-black text-white">{money(order.totalCny)}</div>
            <div className="mt-1 text-[10px]" style={{ color: "rgba(255,255,255,0.6)" }}>下单时间 {formatDate(order.createdAt, true)}</div>
          </div>

          <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
            <div className="mb-2 text-[13px] font-bold" style={{ color: WK.ink }}>商品清单</div>
            {order.items.map((item: any) => (
              <div key={item.id} className="flex items-center gap-3 py-2">
                <img src={item.imageUrl} alt="" className="h-12 w-12 rounded-xl object-cover" style={{ background: WK.primarySoft }} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold" style={{ color: WK.ink }}>{item.name}</div>
                  <div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>{money(item.priceCny)} × {item.qty}</div>
                </div>
                <div className="text-[13px] font-bold" style={{ color: WK.text }}>{money(item.subtotalCny)}</div>
              </div>
            ))}
          </div>

          <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
            <div className="mb-2 text-[13px] font-bold" style={{ color: WK.ink }}>收货信息</div>
            <div className="space-y-2 text-[12px]" style={{ color: WK.text }}>
              <div className="flex items-center gap-2"><User size={14} style={{ color: WK.muted }} />{order.receiverName}</div>
              <div className="flex items-center gap-2"><Phone size={14} style={{ color: WK.muted }} />{order.receiverPhone}</div>
              <div className="flex items-start gap-2"><MapPin size={14} className="mt-0.5 shrink-0" style={{ color: WK.muted }} />{order.receiverAddress}</div>
              {order.buyerNote ? <div className="rounded-xl px-3 py-2 text-[11px]" style={{ background: "#F8F3F5", color: WK.muted }}>备注：{order.buyerNote}</div> : null}
            </div>
          </div>

          {order.invoice ? (
            <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
              <div className="mb-2 text-[13px] font-bold" style={{ color: WK.ink }}>发票信息</div>
              <div className="space-y-1.5 text-[12px]" style={{ color: WK.text }}>
                <div>类型：{order.invoice.type === "company" ? "公司发票" : "个人发票"}</div>
                <div>抬头：{order.invoice.title}</div>
                {order.invoice.type === "company" ? <div>税号：{order.invoice.taxNo}</div> : null}
              </div>
            </div>
          ) : null}

          {walletSummary ? (
            <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[13px] font-bold" style={{ color: WK.ink }}>支付方式</span>
                <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: WK.successSoft, color: WK.success }}>旺咔钱包</span>
              </div>
              <div className="text-[12px] leading-6" style={{ color: WK.text }}>已从旺咔钱包扣款：{walletSummary}</div>
              <p className="mt-1 text-[10px] leading-5" style={{ color: WK.subtle }}>可在「我的 - 旺咔钱包」查看余额。</p>
            </div>
          ) : null}

          {order.status === "pending_payment" || order.status === "proof_submitted" ? (
            <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
              <div className="mb-2 text-[13px] font-bold" style={{ color: WK.ink }}>付款与凭证</div>
              <p className="text-[11px] leading-5" style={{ color: WK.muted }}>{storeSettings.data?.paymentInstruction || "请联系客服确认付款方式。"}</p>
              {storeSettings.data?.serviceContact ? (
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(storeSettings.data?.serviceContact || "");
                      toast.success("客服信息已复制");
                    } catch {
                      toast(storeSettings.data?.serviceContact || "");
                    }
                  }}
                  className="mt-2 flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-[11px]"
                  style={{ background: WK.accentSoft, color: WK.accent }}
                >
                  <span className="truncate">{storeSettings.data.serviceContact}</span>
                  <Copy size={13} className="shrink-0" />
                </button>
              ) : null}

              {order.hasPaymentProof ? (
                <div className="mt-3 flex items-center gap-2 rounded-xl px-3 py-2 text-[11px]" style={{ background: WK.successSoft, color: WK.success }}>
                  <Check size={14} /> 付款凭证已提交{order.paymentNote ? `：${order.paymentNote}` : ""}，等待管理员确认
                </div>
              ) : (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      void chooseProof(event.target.files?.[0]);
                      event.currentTarget.value = "";
                    }}
                  />
                  <input
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    placeholder="付款备注（选填，如付款尾号）"
                    maxLength={100}
                    className="mt-3 w-full rounded-xl px-3 py-2.5 text-[12px] outline-none"
                    style={{ border: `1px solid ${WK.line}`, color: WK.ink, background: "#FFFFFF" }}
                  />
                  <Button kind="ghost" onClick={() => fileRef.current?.click()} loading={uploading} className="mt-2 w-full">
                    <ImagePlus size={15} /> 上传付款凭证
                  </Button>
                </>
              )}
            </div>
          ) : null}

          {order.status === "shipped" || order.status === "completed" ? (
            <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
              <div className="mb-2 flex items-center gap-2 text-[13px] font-bold" style={{ color: WK.ink }}><Truck size={15} style={{ color: WK.accent }} />物流信息</div>
              <div className="text-[12px]" style={{ color: WK.text }}>
                {order.trackingNo
                  ? `${order.trackingCompany ? `${order.trackingCompany} · ` : ""}运单号：${order.trackingNo}`
                  : "商家已发货，运单号稍后补充"}
              </div>
            </div>
          ) : null}

          <div className="rounded-[22px] p-4" style={{ background: WK.paper }}>
            <div className="mb-2 text-[13px] font-bold" style={{ color: WK.ink }}>订单进度</div>
            <div className="space-y-2 text-[11px]" style={{ color: WK.muted }}>
              <div>提交订单 · {formatDate(order.createdAt, true)}</div>
              {order.paidAt ? <div>{walletSummary ? "余额支付成功" : "确认收款"} · {formatDate(order.paidAt, true)}</div> : null}
              {order.shippedAt ? <div>已发货 · {formatDate(order.shippedAt, true)}</div> : null}
              {order.completedAt ? <div>已完成 · {formatDate(order.completedAt, true)}</div> : null}
            </div>
          </div>

          <button type="button" onClick={() => navigate(wkPath())} className="w-full py-2 text-center text-[12px]" style={{ color: WK.muted }}>
            继续逛逛
          </button>
          {uploading ? <div className="flex items-center justify-center gap-1 text-[10px]" style={{ color: WK.muted }}><Loader2 size={12} className="animate-spin" /> 正在上传付款凭证…</div> : null}
        </main>
      )}
    </PageShell>
  );
}
