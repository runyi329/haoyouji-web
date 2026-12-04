import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Barcode,
  Camera,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Eye,
  PackageCheck,
  Plus,
  QrCode,
  RefreshCw,
  Settings2,
  ShieldCheck,
  Trash2,
  Truck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button, EmptyState, Field, inputStyle, Loading, PageShell, TopBar } from "./WangkaUi";
import { formatDate, money, ORDER_STATUS_META, WK, wkPath } from "./wangka-theme";
import { useWangkaPreviewMode } from "./wangka-preview";
import { WangkaScanner } from "./WangkaScanner";
import { getMibanOrderWalletPaymentSummary } from "../../../../shared/miban-wallet-payment";

type TabKey = "overview" | "products" | "orders" | "scan" | "members" | "settings";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overview", label: "概览" },
  { key: "products", label: "商品库存" },
  { key: "orders", label: "订单" },
  { key: "scan", label: "扫码出入库" },
  { key: "members", label: "会员" },
  { key: "settings", label: "店铺设置" },
];

const ORDER_FILTERS = [
  { key: "all", label: "全部" },
  { key: "pending_payment", label: "待付款" },
  { key: "proof_submitted", label: "待确认收款" },
  { key: "paid", label: "待发货" },
  { key: "shipped", label: "已发货" },
  { key: "completed", label: "已完成" },
  { key: "cancelled", label: "已取消" },
];

export function WangkaAdminPage() {
  const [, navigate] = useLocation();
  const context = trpc.wangka.myContext.useQuery(undefined, { retry: 1 });
  const [tab, setTab] = useState<TabKey>("overview");
  const { setPreview } = useWangkaPreviewMode();

  if (context.isLoading) {
    return (
      <PageShell>
        <TopBar title="旺咔管理后台" back={() => navigate(wkPath())} />
        <Loading text="正在验证管理员身份…" />
      </PageShell>
    );
  }

  if (!context.data?.member.isAdmin) {
    return (
      <PageShell>
        <TopBar title="旺咔管理后台" back={() => navigate(wkPath())} />
        <EmptyState
          title="没有管理权限"
          description="当前账号不是旺咔管理员。如需管理商品与订单，请让超级管理员在「会员」里授权。"
          action={<Button onClick={() => navigate(wkPath())}>回到商城</Button>}
        />
      </PageShell>
    );
  }

  return (
    <PageShell className="pb-10">
      <TopBar
        title="旺咔管理后台"
        back={() => navigate(wkPath())}
        right={
          <button
            type="button"
            onClick={() => {
              setPreview(true);
              navigate(wkPath());
            }}
            className="inline-flex h-9 items-center gap-1 rounded-full px-3 text-[11px] font-semibold"
            style={{ background: WK.primarySoft, color: WK.primary }}
          >
            <Eye size={13} /> 用户视角
          </button>
        }
      />
      <div className="sticky top-14 z-20 -mb-px overflow-x-auto border-b px-3 py-2" style={{ background: WK.canvas, borderColor: WK.line }}>
        <div className="flex gap-1.5">
          {TABS.map((item) => {
            const active = item.key === tab;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className="shrink-0 rounded-full px-3.5 py-2 text-[12px] font-semibold transition-colors"
                style={{ background: active ? WK.primary : "#FFFFFF", color: active ? "#FFFFFF" : WK.muted, border: `1px solid ${active ? WK.primary : WK.line}` }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>
      <main className="px-4 pt-3">
        {tab === "overview" ? <OverviewTab onJump={setTab} /> : null}
        {tab === "products" ? <ProductsTab /> : null}
        {tab === "orders" ? <OrdersTab /> : null}
        {tab === "scan" ? <ScanTab /> : null}
        {tab === "members" ? <MembersTab /> : null}
        {tab === "settings" ? <SettingsTab /> : null}
      </main>
    </PageShell>
  );
}

function OverviewTab({ onJump }: { onJump: (tab: TabKey) => void }) {
  const summary = trpc.wangka.admin.summary.useQuery(undefined, { retry: 1 });
  const orders = trpc.wangka.admin.orders.useQuery({ status: "proof_submitted" }, { retry: 1 });
  const movements = trpc.wangka.admin.movements.useQuery(undefined, { retry: 1 });
  const data = summary.data;

  const stats = [
    { label: "待确认收款", value: data?.proofSubmitted ?? 0, color: WK.blue, bg: WK.blueSoft, tab: "orders" as TabKey },
    { label: "待发货", value: data?.paid ?? 0, color: WK.primary, bg: WK.primarySoft, tab: "orders" as TabKey },
    { label: "会员", value: data?.members ?? 0, color: WK.accent, bg: WK.accentSoft, tab: "members" as TabKey },
    { label: "档案", value: data?.pets ?? 0, color: WK.warning, bg: WK.warningSoft, tab: "members" as TabKey },
  ];

  return (
    <div className="space-y-3">
      <section className="relative overflow-hidden rounded-[24px] p-4 text-white" style={{ background: `linear-gradient(135deg, ${WK.primaryDark}, ${WK.primary})` }}>
        <div className="pointer-events-none absolute -right-8 -top-8 h-28 w-28 rounded-full bg-white/10" />
        <div className="text-[11px] text-white/75">共享库存总量（与米伴实时同步）</div>
        <div className="mt-1 flex items-end gap-2">
          <span className="text-[32px] font-bold leading-none">{summary.isLoading ? "—" : data?.stock ?? 0}</span>
          <span className="pb-0.5 text-[11px] text-white/70">件</span>
        </div>
        <button type="button" onClick={() => onJump("scan")} className="mt-3 inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[11px] font-semibold">
          <Camera size={13} /> 去扫码入库
        </button>
      </section>

      <div className="grid grid-cols-2 gap-2.5">
        {stats.map((stat) => (
          <button key={stat.label} type="button" onClick={() => onJump(stat.tab)} className="rounded-[20px] p-3.5 text-left" style={{ background: WK.paper }}>
            <div className="grid h-8 w-8 place-items-center rounded-xl" style={{ background: stat.bg, color: stat.color }}>
              <ClipboardList size={15} />
            </div>
            <div className="mt-2 text-[22px] font-bold leading-none" style={{ color: WK.ink }}>{summary.isLoading ? "—" : stat.value}</div>
            <div className="mt-1 text-[10px]" style={{ color: WK.muted }}>{stat.label}</div>
          </button>
        ))}
      </div>

      <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[13px] font-bold" style={{ color: WK.ink }}>待确认收款的订单</span>
          <button type="button" onClick={() => onJump("orders")} className="text-[11px] font-semibold" style={{ color: WK.primary }}>全部订单</button>
        </div>
        {(orders.data || []).length === 0 ? (
          <p className="py-4 text-center text-[11px]" style={{ color: WK.muted }}>暂无待确认的付款凭证</p>
        ) : (
          <div className="divide-y" style={{ borderColor: WK.line }}>
            {(orders.data || []).slice(0, 3).map((order: any) => (
              <button key={order.id} type="button" onClick={() => onJump("orders")} className="flex w-full items-center gap-2 py-2.5 text-left">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-semibold" style={{ color: WK.text }}>{order.orderNo}</div>
                  <div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>{order.userName || order.receiverName} · {formatDate(order.createdAt, true)}</div>
                </div>
                <span className="text-[12px] font-bold" style={{ color: WK.primary }}>{order.totalCny}</span>
                <ChevronRight size={14} style={{ color: WK.subtle }} />
              </button>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[13px] font-bold" style={{ color: WK.ink }}>最近库存动态</span>
          <button type="button" onClick={() => onJump("scan")} className="text-[11px] font-semibold" style={{ color: WK.primary }}>库存流水</button>
        </div>
        {(movements.data || []).length === 0 ? (
          <p className="py-4 text-center text-[11px]" style={{ color: WK.muted }}>还没有库存变动</p>
        ) : (
          <div className="space-y-2">
            {(movements.data || []).slice(0, 4).map((movement: any) => (
              <div key={movement.id} className="flex items-center justify-between gap-2 text-[11px]">
                <div className="min-w-0">
                  <div className="truncate font-semibold" style={{ color: WK.text }}>{movementEventLabel(movement.eventType)}</div>
                  <div className="truncate text-[10px]" style={{ color: WK.subtle }}>{formatDate(movement.createdAt, true)} · {movement.operatorName || "系统"}</div>
                </div>
                <span className="font-bold" style={{ color: movement.deltaQty >= 0 ? WK.success : WK.danger }}>
                  {movement.deltaQty >= 0 ? "+" : ""}{movement.deltaQty}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function ProductsTab() {
  const utils = trpc.useUtils();
  const products = trpc.wangka.admin.products.useQuery(undefined, { retry: 1 });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [qr, setQr] = useState<{ code: string; title: string } | null>(null);

  const setStock = trpc.wangka.admin.setStock.useMutation({
    onSuccess: (result: any) => {
      toast.success(`库存已更新：${result.before} → ${result.after}`);
      utils.wangka.admin.products.invalidate();
      utils.wangka.admin.summary.invalidate();
      utils.wangka.admin.movements.invalidate();
    },
    onError: (error) => toast.error(error.message || "库存更新失败"),
  });

  const toggle = trpc.wangka.admin.toggleActive.useMutation({
    onSuccess: (_data, variables) => {
      toast.success(variables.isActive ? "已上架" : "已下架，米伴同步隐藏");
      utils.wangka.admin.products.invalidate();
    },
    onError: (error) => toast.error(error.message || "操作失败"),
  });

  return (
    <div className="space-y-3">
      <div className="rounded-2xl px-4 py-3 text-[11px] leading-5" style={{ background: WK.accentSoft, color: "#2F776B" }}>
        商品资料与米伴「旺咔限时」共用一份目录，库存也写在同一张表。这里的上下架和数量调整会立即反映到米伴。
      </div>
      {products.isLoading ? <Loading /> : null}
      {(products.data || []).map((product: any) => (
        <section key={product.key} className="overflow-hidden rounded-[22px]" style={{ background: WK.paper }}>
          <div className="flex gap-3 p-3.5">
            <img src={product.image} alt={product.title} className="h-16 w-16 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold" style={{ color: WK.primary }}>{product.brand} · {product.badge || "在售"}</div>
              <div className="mt-0.5 line-clamp-2 text-[12px] font-bold leading-5" style={{ color: WK.ink }}>{product.title}</div>
              <div className="mt-1 text-[10px]" style={{ color: WK.muted }}>合计库存 {product.totalStock} 件 · {product.skus.length} 个规格</div>
            </div>
          </div>
          <div className="border-t px-3.5 pb-3.5" style={{ borderColor: WK.line }}>
            {product.skus.map((sku: any) => {
              const draftKey = `${product.key}:${sku.id}`;
              const draft = drafts[draftKey] ?? String(sku.stockQty);
              const dirty = draft !== String(sku.stockQty);
              return (
                <div key={sku.id} className="border-b py-3 last:border-b-0" style={{ borderColor: WK.line }}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-semibold" style={{ color: WK.text }}>{sku.name}</div>
                      <div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>{money(sku.priceCny)} · 每单限购 {sku.maxPurchaseQty}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggle.mutate({ productKey: product.key, skuId: sku.id, isActive: !sku.isActive })}
                      className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold"
                      style={{ background: sku.isActive ? WK.successSoft : WK.dangerSoft, color: sku.isActive ? WK.success : WK.danger }}
                    >
                      {sku.isActive ? "已上架" : "已下架"}
                    </button>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="flex h-10 flex-1 items-center rounded-xl border px-2" style={{ borderColor: WK.line }}>
                      <span className="text-[10px]" style={{ color: WK.subtle }}>库存</span>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={0}
                        value={draft}
                        onChange={(event) => setDrafts((current) => ({ ...current, [draftKey]: event.target.value }))}
                        className="min-w-0 flex-1 bg-transparent px-2 text-right text-[14px] font-bold outline-none"
                        style={{ color: WK.ink }}
                      />
                      <span className="text-[10px]" style={{ color: WK.subtle }}>件</span>
                    </div>
                    <Button
                      kind={dirty ? "primary" : "quiet"}
                      disabled={!dirty}
                      loading={setStock.isPending && setStock.variables?.skuId === sku.id}
                      onClick={() => {
                        const value = Number(draft);
                        if (!Number.isInteger(value) || value < 0) return toast.error("请输入正确的库存数量");
                        setStock.mutate({ productKey: product.key, skuId: sku.id, stockQty: value, note: "旺咔后台手动设置库存" });
                      }}
                      className="!h-10 shrink-0 !px-3 !text-[11px]"
                    >
                      保存
                    </Button>
                    <button
                      type="button"
                      onClick={() => setQr({ code: `WANGKA|${product.key}|${sku.id}`, title: `${product.title} · ${sku.name}` })}
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-xl"
                      style={{ background: WK.primarySoft, color: WK.primary }}
                      aria-label="查看商品二维码"
                    >
                      <QrCode size={17} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {qr ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-6" onClick={() => setQr(null)}>
          <div className="w-full max-w-xs rounded-[26px] bg-white p-5 text-center" onClick={(event) => event.stopPropagation()}>
            <div className="mx-auto w-fit rounded-2xl border p-3" style={{ borderColor: WK.line }}>
              <QRCodeSVG value={qr.code} size={190} fgColor={WK.ink} />
            </div>
            <div className="mt-3 line-clamp-2 text-[12px] font-semibold" style={{ color: WK.text }}>{qr.title}</div>
            <div className="mt-1 break-all rounded-lg px-2 py-1.5 text-[10px]" style={{ background: WK.canvas, color: WK.muted }}>{qr.code}</div>
            <p className="mt-2 text-[10px]" style={{ color: WK.subtle }}>打印或保存此二维码，贴在商品外箱上，管理员扫码即可入库。</p>
            <Button className="mt-3 w-full" onClick={() => setQr(null)}>关闭</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function OrdersTab() {
  const utils = trpc.useUtils();
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const orders = trpc.wangka.admin.orders.useQuery({ status }, { retry: 1 });

  return (
    <div className="space-y-3">
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {ORDER_FILTERS.map((item) => {
          const active = item.key === status;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setStatus(item.key)}
              className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-semibold"
              style={{ background: active ? WK.ink : "#FFFFFF", color: active ? "#FFFFFF" : WK.muted, border: `1px solid ${active ? WK.ink : WK.line}` }}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {orders.isLoading ? <Loading /> : null}
      {!orders.isLoading && (orders.data || []).length === 0 ? <EmptyState title="没有符合条件的订单" description="新订单会实时出现在这里。" /> : null}
      {(orders.data || []).map((order: any) => {
        const meta = ORDER_STATUS_META[order.status] || { label: order.status, color: WK.muted, bg: "#F6EFF2" };
        return (
          <button key={order.id} type="button" onClick={() => setSelectedId(order.id)} className="w-full rounded-[20px] p-3.5 text-left" style={{ background: WK.paper }}>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-semibold" style={{ color: WK.text }}>{order.orderNo}</span>
              <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: meta.color, background: meta.bg }}>{meta.label}</span>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <div className="flex -space-x-2">
                {(order.items || []).slice(0, 3).map((item: any) => (
                  <img key={item.id} src={item.imageUrl} alt={item.name} className="h-9 w-9 rounded-lg border-2 border-white object-cover" />
                ))}
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[11px]" style={{ color: WK.muted }}>{order.userName || order.receiverName} · {(order.items || []).reduce((sum: number, item: any) => sum + item.qty, 0)} 件</div>
                <div className="mt-0.5 text-[10px]" style={{ color: WK.subtle }}>{formatDate(order.createdAt, true)}</div>
              </div>
              <span className="text-[14px] font-bold" style={{ color: WK.primary }}>{order.totalCny}</span>
            </div>
          </button>
        );
      })}
      {selectedId ? <OrderDetailSheet id={selectedId} onClose={() => setSelectedId(null)} onChanged={() => { utils.wangka.admin.orders.invalidate(); utils.wangka.admin.summary.invalidate(); }} /> : null}
    </div>
  );
}

function OrderDetailSheet({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const utils = trpc.useUtils();
  const detail = trpc.wangka.admin.orderDetail.useQuery({ id }, { retry: 1 });
  const [trackingNo, setTrackingNo] = useState("");
  const order: any = detail.data;
  const meta = order ? ORDER_STATUS_META[order.status] : null;
  const walletSummary = order ? getMibanOrderWalletPaymentSummary(order) : null;

  const refresh = () => {
    utils.wangka.admin.orderDetail.invalidate({ id });
    onChanged();
  };
  const confirmPaid = trpc.wangka.admin.confirmPaid.useMutation({
    onSuccess: () => { toast.success("已确认收款，库存已扣减"); refresh(); },
    onError: (error) => toast.error(error.message || "确认收款失败"),
  });
  const ship = trpc.wangka.admin.ship.useMutation({
    onSuccess: () => { toast.success("已标记发货"); refresh(); },
    onError: (error) => toast.error(error.message || "发货失败"),
  });
  const complete = trpc.wangka.admin.complete.useMutation({
    onSuccess: () => { toast.success("订单已完成"); refresh(); },
    onError: (error) => toast.error(error.message || "操作失败"),
  });

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" onClick={onClose}>
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-4 pb-6" onClick={(event) => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <span className="text-[15px] font-bold" style={{ color: WK.ink }}>订单详情</span>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full" style={{ background: WK.canvas }} aria-label="关闭">
            <X size={16} style={{ color: WK.muted }} />
          </button>
        </div>
        {detail.isLoading ? <Loading /> : !order ? <EmptyState title="订单不存在" /> : (
          <div className="space-y-3">
            <div className="rounded-2xl p-3" style={{ background: WK.canvas }}>
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold" style={{ color: WK.text }}>{order.orderNo}</span>
                {meta ? <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: meta.color, background: meta.bg }}>{meta.label}</span> : null}
              </div>
              <div className="mt-1 text-[10px]" style={{ color: WK.muted }}>下单时间 {formatDate(order.createdAt, true)}</div>
            </div>
            <div className="rounded-2xl border p-3" style={{ borderColor: WK.line }}>
              <div className="text-[12px] font-semibold" style={{ color: WK.ink }}>收货信息</div>
              <div className="mt-1.5 text-[11px] leading-5" style={{ color: WK.text }}>{order.receiverName} · {order.receiverPhone}</div>
              <div className="text-[11px] leading-5" style={{ color: WK.muted }}>{order.receiverAddress}</div>
              {order.buyerNote ? <div className="mt-1 text-[10px]" style={{ color: WK.subtle }}>买家备注：{order.buyerNote}</div> : null}
            </div>
            {order.invoice ? (
              <div className="rounded-2xl border p-3" style={{ borderColor: WK.line }}>
                <div className="text-[12px] font-semibold" style={{ color: WK.ink }}>发票信息</div>
                <div className="mt-1.5 text-[11px] leading-5" style={{ color: WK.text }}>
                  {order.invoice.type === "company" ? "公司发票" : "个人发票"} · {order.invoice.title}
                </div>
                {order.invoice.type === "company" ? <div className="text-[10px]" style={{ color: WK.muted }}>税号：{order.invoice.taxNo}</div> : null}
              </div>
            ) : null}
            {walletSummary ? (
              <div className="rounded-2xl border p-3" style={{ borderColor: WK.line }}>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold" style={{ color: WK.ink }}>支付方式</span>
                  <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: WK.successSoft, color: WK.success }}>旺咔钱包</span>
                </div>
                <div className="mt-1.5 text-[11px] leading-5" style={{ color: WK.text }}>已扣款：{walletSummary}</div>
                <div className="text-[10px]" style={{ color: WK.subtle }}>款项已进入旺咔钱包账本，无需再确认收款。</div>
              </div>
            ) : null}
            <div className="rounded-2xl border p-3" style={{ borderColor: WK.line }}>
              <div className="text-[12px] font-semibold" style={{ color: WK.ink }}>商品</div>
              <div className="mt-1 divide-y" style={{ borderColor: WK.line }}>
                {(order.items || []).map((item: any) => (
                  <div key={item.id} className="flex items-center gap-2 py-2">
                    <img src={item.imageUrl} alt={item.name} className="h-11 w-11 rounded-lg object-cover" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[11px] font-semibold" style={{ color: WK.text }}>{item.name}</div>
                      <div className="text-[10px]" style={{ color: WK.muted }}>{item.priceCny} × {item.qty}</div>
                    </div>
                    <span className="text-[11px] font-bold" style={{ color: WK.text }}>{item.subtotalCny}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between border-t pt-2" style={{ borderColor: WK.line }}>
                <span className="text-[11px]" style={{ color: WK.muted }}>合计</span>
                <span className="text-[16px] font-bold" style={{ color: WK.primary }}>{order.totalCny}</span>
              </div>
            </div>
            {!walletSummary ? (
              <div className="rounded-2xl border p-3" style={{ borderColor: WK.line }}>
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold" style={{ color: WK.ink }}>付款凭证</span>
                  {order.hasPaymentProof ? <span className="text-[10px]" style={{ color: WK.success }}>已上传</span> : <span className="text-[10px]" style={{ color: WK.muted }}>未上传</span>}
                </div>
                {order.paymentNote ? <div className="mt-1 text-[10px]" style={{ color: WK.muted }}>备注：{order.paymentNote}</div> : null}
                {order.proofUrl ? (
                  <a href={order.proofUrl} target="_blank" rel="noreferrer" className="mt-2 block">
                    <img src={order.proofUrl} alt="付款凭证" className="max-h-64 w-full rounded-xl object-contain" style={{ background: WK.canvas }} />
                  </a>
                ) : order.hasPaymentProof ? (
                  <div className="mt-2 rounded-xl px-3 py-6 text-center text-[10px]" style={{ background: WK.canvas, color: WK.muted }}>凭证预览生成失败，稍后重试</div>
                ) : null}
              </div>
            ) : null}
            {order.trackingNo ? (
              <div className="rounded-2xl border p-3 text-[11px]" style={{ borderColor: WK.line, color: WK.text }}>
                <Truck size={13} className="mr-1 inline" /> 物流单号：{order.trackingNo}
              </div>
            ) : null}
            <div className="space-y-2 pt-1">
              {["pending_payment", "proof_submitted"].includes(order.status) ? (
                <Button className="w-full" loading={confirmPaid.isPending} onClick={() => {
                  if (window.confirm("确认已收到该订单的款项？确认后将立即扣减共享库存。")) confirmPaid.mutate({ id });
                }}>
                  <CheckCircle2 size={15} /> 确认收款并扣库存
                </Button>
              ) : null}
              {order.status === "paid" ? (
                <div className="flex gap-2">
                  <input style={{ ...inputStyle, flex: 1 }} value={trackingNo} onChange={(event) => setTrackingNo(event.target.value)} placeholder="物流单号（可不填）" />
                  <Button loading={ship.isPending} onClick={() => ship.mutate({ id, trackingNo: trackingNo.trim() })}>发货</Button>
                </div>
              ) : null}
              {order.status === "shipped" ? (
                <Button className="w-full" loading={complete.isPending} onClick={() => complete.mutate({ id })}>
                  <PackageCheck size={15} /> 标记订单完成
                </Button>
              ) : null}
              {order.status === "completed" || order.status === "cancelled" ? (
                <p className="text-center text-[10px]" style={{ color: WK.subtle }}>该订单已结束，无需进一步操作</p>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function ScanTab() {
  const utils = trpc.useUtils();
  const [codeInput, setCodeInput] = useState("");
  const [resolved, setResolved] = useState<any | null>(null);
  const [looking, setLooking] = useState(false);
  const [direction, setDirection] = useState<"in" | "out">("in");
  const [qty, setQty] = useState("1");
  const [note, setNote] = useState("");
  const [paused, setPaused] = useState(false);
  const movements = trpc.wangka.admin.movements.useQuery(undefined, { retry: 1 });
  const barcodes = trpc.wangka.admin.barcodes.useQuery(undefined, { retry: 1 });
  const products = trpc.wangka.admin.products.useQuery(undefined, { retry: 1 });
  const [binding, setBinding] = useState({ productKey: "", skuId: "", code: "", note: "" });

  const scanAdjust = trpc.wangka.admin.scanAdjust.useMutation({
    onSuccess: (result: any) => {
      toast.success(`${result.title} ${direction === "in" ? "入库" : "出库"} ${qty} 件，库存 ${result.before} → ${result.after}`);
      setPaused(false);
      setResolved(null);
      setCodeInput("");
      setQty("1");
      setNote("");
      utils.wangka.admin.movements.invalidate();
      utils.wangka.admin.products.invalidate();
      utils.wangka.admin.summary.invalidate();
    },
    onError: (error) => toast.error(error.message || "库存调整失败"),
  });

  const saveBarcode = trpc.wangka.admin.saveBarcode.useMutation({
    onSuccess: () => {
      toast.success("条码已绑定");
      setBinding({ productKey: "", skuId: "", code: "", note: "" });
      utils.wangka.admin.barcodes.invalidate();
    },
    onError: (error) => toast.error(error.message || "条码绑定失败"),
  });

  const deleteBarcode = trpc.wangka.admin.deleteBarcode.useMutation({
    onSuccess: () => {
      toast.success("条码已删除");
      utils.wangka.admin.barcodes.invalidate();
    },
    onError: (error) => toast.error(error.message || "删除失败"),
  });

  const lookup = async (raw: string) => {
    const code = raw.trim();
    if (!code) return;
    setLooking(true);
    setPaused(true);
    setCodeInput(code);
    try {
      const result = await utils.wangka.scan.resolve.fetch({ code });
      setResolved(result);
    } catch (error: any) {
      setResolved(null);
      toast.error(error?.message || "没有找到这个商品码，请先在下方绑定");
      setPaused(false);
    } finally {
      setLooking(false);
    }
  };

  const selectedProduct = (products.data || []).find((product: any) => product.key === binding.productKey);
  const productOptions = products.data || [];

  return (
    <div className="space-y-3">
      <WangkaScanner onDetected={lookup} paused={paused} />
      <div className="rounded-[20px] p-3" style={{ background: WK.paper }}>
        <Field label="手动输入或粘贴商品码">
          <div className="flex gap-2">
            <input style={{ ...inputStyle, flex: 1 }} value={codeInput} onChange={(event) => setCodeInput(event.target.value)} placeholder="WANGKA|商品key|规格id" />
            <Button loading={looking} onClick={() => lookup(codeInput)}>查询</Button>
          </div>
        </Field>
      </div>

      {resolved ? (
        <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
          <div className="flex gap-3">
            <img src={resolved.image} alt={resolved.title} className="h-16 w-16 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <div className="line-clamp-2 text-[12px] font-bold leading-5" style={{ color: WK.ink }}>{resolved.title}</div>
              <div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>{resolved.skuName}</div>
              <div className="mt-1 text-[11px] font-semibold" style={{ color: WK.primary }}>当前库存 {resolved.stockQty} 件</div>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setDirection("in")} className="flex h-10 items-center justify-center gap-1 rounded-xl text-[12px] font-semibold" style={{ background: direction === "in" ? WK.success : "#F6F3F4", color: direction === "in" ? "#FFFFFF" : WK.muted }}>
              <ArrowDownToLine size={15} /> 入库
            </button>
            <button type="button" onClick={() => setDirection("out")} className="flex h-10 items-center justify-center gap-1 rounded-xl text-[12px] font-semibold" style={{ background: direction === "out" ? WK.danger : "#F6F3F4", color: direction === "out" ? "#FFFFFF" : WK.muted }}>
              <ArrowUpFromLine size={15} /> 出库
            </button>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Field label="数量">
              <input style={{ ...inputStyle, textAlign: "center" }} type="number" inputMode="numeric" min={1} value={qty} onChange={(event) => setQty(event.target.value)} />
            </Field>
            <div className="col-span-2">
              <Field label="备注（可选）">
                <input style={inputStyle} value={note} onChange={(event) => setNote(event.target.value)} placeholder="例如：新到货 12 箱" maxLength={200} />
              </Field>
            </div>
          </div>
          <Button
            className="mt-3 w-full"
            loading={scanAdjust.isPending}
            onClick={() => {
              const value = Number(qty);
              if (!Number.isInteger(value) || value < 1) return toast.error("请输入正确的数量");
              if (direction === "out" && value > resolved.stockQty) return toast.error("出库数量不能超过当前库存");
              scanAdjust.mutate({ code: resolved.code, direction, qty: value, note: note.trim() });
            }}
          >
            {direction === "in" ? "确认入库" : "确认出库"} {qty || 0} 件
          </Button>
          <button type="button" onClick={() => { setResolved(null); setPaused(false); }} className="mt-2 w-full text-center text-[10px]" style={{ color: WK.subtle }}>
            取消本次扫码
          </button>
        </section>
      ) : null}

      <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
        <div className="mb-2 flex items-center gap-1.5">
          <Barcode size={15} style={{ color: WK.primary }} />
          <span className="text-[13px] font-bold" style={{ color: WK.ink }}>已绑定的商品码</span>
        </div>
        <p className="mb-2 text-[10px] leading-4" style={{ color: WK.muted }}>扫码默认按商品码识别。新商品可在这里把二维码内容绑定到某个规格。</p>
        <div className="space-y-2">
          {(barcodes.data || []).map((barcode: any) => (
            <div key={barcode.id} className="flex items-center gap-2 rounded-xl border p-2" style={{ borderColor: WK.line }}>
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ background: WK.canvas }}>
                <QrCode size={16} style={{ color: WK.ink }} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="break-all text-[10px] font-semibold" style={{ color: WK.text }}>{barcode.code}</div>
                <div className="truncate text-[9px]" style={{ color: WK.subtle }}>{barcode.productKey} · {barcode.skuId}{barcode.note ? ` · ${barcode.note}` : ""}</div>
              </div>
              <button type="button" onClick={() => { if (window.confirm("删除这个商品码？")) deleteBarcode.mutate({ id: barcode.id }); }} className="grid h-8 w-8 place-items-center rounded-lg" style={{ background: WK.dangerSoft, color: WK.danger }} aria-label="删除条码">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
        <div className="mt-3 rounded-xl p-3" style={{ background: WK.canvas }}>
          <div className="mb-2 text-[11px] font-semibold" style={{ color: WK.text }}>新增绑定</div>
          <div className="space-y-2">
            <select
              style={inputStyle}
              value={binding.productKey}
              onChange={(event) => {
                const productKey = event.target.value;
                const product: any = productOptions.find((item: any) => item.key === productKey);
                const skuId = product?.skus?.[0]?.id || "";
                setBinding({ ...binding, productKey, skuId, code: productKey && skuId ? `WANGKA|${productKey}|${skuId}` : "" });
              }}
            >
              <option value="">选择商品</option>
              {productOptions.map((product: any) => <option key={product.key} value={product.key}>{product.title}</option>)}
            </select>
            <select style={inputStyle} value={binding.skuId} onChange={(event) => setBinding({ ...binding, skuId: event.target.value })} disabled={!selectedProduct}>
              <option value="">选择规格</option>
              {(selectedProduct?.skus || []).map((sku: any) => <option key={sku.id} value={sku.id}>{sku.name}</option>)}
            </select>
            <input style={inputStyle} value={binding.code} onChange={(event) => setBinding({ ...binding, code: event.target.value })} placeholder="二维码内容，例如 WANGKA|..." />
            <input style={inputStyle} value={binding.note} onChange={(event) => setBinding({ ...binding, note: event.target.value })} placeholder="备注（可选）" />
            <Button
              className="w-full"
              loading={saveBarcode.isPending}
              onClick={() => {
                if (!binding.productKey || !binding.skuId) return toast.error("请选择商品和规格");
                if (binding.code.trim().length < 3) return toast.error("请填写二维码内容");
                saveBarcode.mutate({ productKey: binding.productKey, skuId: binding.skuId, code: binding.code.trim(), note: binding.note.trim() });
              }}
            >
              <Plus size={14} /> 绑定商品码
            </Button>
          </div>
        </div>
      </section>

      <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-[13px] font-bold" style={{ color: WK.ink }}>库存流水</span>
          <button type="button" onClick={() => movements.refetch()} className="inline-flex items-center gap-1 text-[10px]" style={{ color: WK.muted }}>
            <RefreshCw size={11} /> 刷新
          </button>
        </div>
        {(movements.data || []).length === 0 ? <p className="py-3 text-center text-[11px]" style={{ color: WK.muted }}>暂无流水</p> : (
          <div className="divide-y" style={{ borderColor: WK.line }}>
            {(movements.data || []).map((movement: any) => (
              <div key={movement.id} className="flex items-center gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[11px] font-semibold" style={{ color: WK.text }}>{movementEventLabel(movement.eventType)}</div>
                  <div className="truncate text-[9px]" style={{ color: WK.subtle }}>{movement.skuId} · {formatDate(movement.createdAt, true)} · {movement.operatorName || "系统"}</div>
                  {movement.note ? <div className="truncate text-[9px]" style={{ color: WK.muted }}>{movement.note}</div> : null}
                </div>
                <div className="text-right">
                  <div className="text-[12px] font-bold" style={{ color: movement.deltaQty >= 0 ? WK.success : WK.danger }}>{movement.deltaQty >= 0 ? "+" : ""}{movement.deltaQty}</div>
                  <div className="text-[9px]" style={{ color: WK.subtle }}>{movement.stockBefore} → {movement.stockAfter}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function MembersTab() {
  const utils = trpc.useUtils();
  const members = trpc.wangka.admin.members.useQuery(undefined, { retry: 1 });
  const setRole = trpc.wangka.admin.setMemberRole.useMutation({
    onSuccess: () => {
      toast.success("会员身份已更新");
      utils.wangka.admin.members.invalidate();
    },
    onError: (error) => toast.error(error.message || "操作失败"),
  });

  return (
    <div className="space-y-3">
      <div className="rounded-2xl px-4 py-3 text-[11px] leading-5" style={{ background: WK.primarySoft, color: WK.primaryDark }}>
        会员首次进入商城会自动建档。设为管理员后，对方也能管理商品、库存和订单；超级管理员始终拥有全部权限。
      </div>
      {members.isLoading ? <Loading /> : null}
      {(members.data || []).map((member: any) => (
        <div key={member.id} className="flex items-center gap-3 rounded-[20px] p-3.5" style={{ background: WK.paper }}>
          {member.avatar ? (
            <img src={member.avatar} alt={member.name} className="h-10 w-10 rounded-full object-cover" />
          ) : (
            <div className="grid h-10 w-10 place-items-center rounded-full" style={{ background: WK.primarySoft, color: WK.primary }}><Users size={17} /></div>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-[12px] font-semibold" style={{ color: WK.ink }}>{member.name || `会员 ${member.userId}`}</span>
              {member.role === "admin" ? <ShieldCheck size={12} style={{ color: WK.primary }} /> : null}
            </div>
            <div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>{member.phone || "未绑定手机"} · {formatDate(member.createdAt)} 加入</div>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = member.role === "admin" ? "member" : "admin";
              if (window.confirm(`确定把 ${member.name || "该会员"} 设为${next === "admin" ? "管理员" : "普通会员"}吗？`)) {
                setRole.mutate({ userId: member.userId, role: next });
              }
            }}
            className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold"
            style={{ background: member.role === "admin" ? WK.successSoft : WK.canvas, color: member.role === "admin" ? WK.success : WK.muted }}
          >
            {member.role === "admin" ? "管理员" : "设为管理员"}
          </button>
        </div>
      ))}
    </div>
  );
}

function SettingsTab() {
  const utils = trpc.useUtils();
  const settings = trpc.wangka.admin.settings.useQuery(undefined, { retry: 1 });
  const [form, setForm] = useState({ paymentInstruction: "", serviceContact: "" });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded || !settings.data) return;
    setForm({ paymentInstruction: settings.data.paymentInstruction, serviceContact: settings.data.serviceContact });
    setLoaded(true);
  }, [loaded, settings.data]);

  const save = trpc.wangka.admin.saveSettings.useMutation({
    onSuccess: () => {
      toast.success("店铺设置已保存");
      utils.wangka.storeSettings.invalidate();
      utils.wangka.admin.settings.invalidate();
    },
    onError: (error) => toast.error(error.message || "保存失败"),
  });

  return (
    <div className="space-y-3">
      <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
        <div className="mb-3 flex items-center gap-1.5">
          <Settings2 size={15} style={{ color: WK.primary }} />
          <span className="text-[13px] font-bold" style={{ color: WK.ink }}>付款说明</span>
        </div>
        <textarea
          value={form.paymentInstruction}
          onChange={(event) => setForm({ ...form, paymentInstruction: event.target.value })}
          rows={5}
          maxLength={2000}
          placeholder="例如：下单后请添加客服微信，转账后上传付款截图，客服确认后发货。"
          style={{ ...inputStyle, height: "auto", padding: "10px 13px", lineHeight: 1.7 }}
        />
        <p className="mt-2 text-[10px]" style={{ color: WK.subtle }}>会显示在用户结算成功后的提示里。</p>
      </section>
      <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
        <div className="mb-3 flex items-center gap-1.5">
          <Users size={15} style={{ color: WK.primary }} />
          <span className="text-[13px] font-bold" style={{ color: WK.ink }}>客服联系方式</span>
        </div>
        <input
          style={inputStyle}
          value={form.serviceContact}
          onChange={(event) => setForm({ ...form, serviceContact: event.target.value })}
          placeholder="微信号 / 手机号 / 客服说明"
          maxLength={500}
        />
        <p className="mt-2 text-[10px]" style={{ color: WK.subtle }}>显示在「我的」页面，用户点击可复制。</p>
      </section>
      <Button className="w-full" loading={save.isPending} onClick={() => save.mutate({ paymentInstruction: form.paymentInstruction.trim(), serviceContact: form.serviceContact.trim() })}>
        保存店铺设置
      </Button>
      <div className="rounded-2xl px-4 py-3 text-[10px] leading-5" style={{ background: WK.canvas, color: WK.muted }}>
        商品资料来自米伴共享目录，旺咔后台可调整库存和上下架；订单、会员和档案保存在旺咔自己的数据表里，不影响米伴订单。
      </div>
    </div>
  );
}

function movementEventLabel(eventType: string) {
  const map: Record<string, string> = {
    wangka_set: "后台设置库存",
    wangka_order: "订单确认收款",
    wangka_scan_in: "扫码入库",
    wangka_scan_out: "扫码出库",
  };
  return map[eventType] || eventType;
}
