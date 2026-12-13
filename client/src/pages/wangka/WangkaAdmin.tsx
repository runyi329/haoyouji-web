import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowDownToLine,
  ArrowLeft,
  ArrowUpFromLine,
  Ban,
  Barcode,
  Boxes,
  CalendarDays,
  ChartColumn,
  CheckCircle2,
  ChevronDown,
  CircleDollarSign,
  ChevronUp,
  ClipboardList,
  Download,
  Minus,
  PackageCheck,
  Pencil,
  PieChart,
  Plus,
  QrCode,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  Save,
  ScanLine,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
  Undo2,
  Users,
  UsersRound,
  WalletCards,
  X,
} from "lucide-react";
import QRCode from "qrcode";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button, EmptyState, Field, inputStyle, Loading, PageShell, TopBar } from "./WangkaUi";
import { formatDate, money, ORDER_STATUS_META, WK, WK_BRAND_LOGO, wkPath } from "./wangka-theme";
import { WangkaScanner } from "./WangkaScanner";
import { BarcodeProductList } from "./WangkaBarcodeAdmin";
import { WaybillScanField } from "@/components/waybill/WaybillScanField";
import { WAYBILL_COURIERS } from "@/components/waybill/waybill-courier";
import { AutoConfirmCountdown } from "@/components/order/AutoConfirmCountdown";
import { STORE_ACCOUNT_EVENT_LABEL, WangkaStoreAccountCard } from "./WangkaStoreAccountCard";
import { getMibanOrderWalletPaymentSummary } from "../../../../shared/miban-wallet-payment";

type TabKey = "orders" | "members" | "inventory" | "products" | "finance";

const TABS: Array<{ key: TabKey; label: string; desc: string; icon: any }> = [
  { key: "orders", label: "订单管理", desc: "收款确认、发货与订单状态", icon: ClipboardList },
  { key: "members", label: "会员管理", desc: "会员身份、档案与权限", icon: Users },
  { key: "inventory", label: "库存管理", desc: "扫码出入库、库存流水与商品码", icon: Boxes },
  { key: "products", label: "商品管理", desc: "商品资料、编号条码与上下架", icon: PackageCheck },
  { key: "finance", label: "账目管理", desc: "今日收入、客户分析与账目明细", icon: WalletCards },
];

const adminInputClass =
  "w-full min-w-0 max-w-full h-11 rounded-[14px] border border-[#EAD3DC] bg-white px-3 text-[13px] text-[#4A2B38] outline-none placeholder:text-[#B4969E]";

const ORDER_FILTERS = [
  { key: "all", label: "全部" },
  { key: "pending_payment", label: "待付款" },
  { key: "proof_submitted", label: "待确认收款" },
  { key: "paid", label: "待发货" },
  { key: "refund_requested", label: "取消申请" },
  { key: "shipped", label: "已发货" },
  { key: "completed", label: "已完成" },
  { key: "cancelled", label: "已取消" },
  { key: "revoked", label: "已撤销" },
];

export function WangkaAdminPage() {
  const [, navigate] = useLocation();
  const search = useSearch();
  const context = trpc.wangka.myContext.useQuery(undefined, { retry: 1 });
  const [tab, setTab] = useState<TabKey>(() => {
    const requested = new URLSearchParams(search).get("tab");
    return TABS.some((item) => item.key === requested) ? (requested as TabKey) : "orders";
  });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const orderIdParam = new URLSearchParams(search).get("orderId");
  const initialOrderId = orderIdParam && /^[1-9]\d{0,9}$/.test(orderIdParam) ? Number(orderIdParam) : null;
  if (context.isLoading && !context.data) {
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
            onClick={() => setSettingsOpen(true)}
            aria-label="店铺设置"
            className="grid h-9 w-9 place-items-center rounded-full"
            style={{ background: WK.paper, color: WK.muted, border: `1px solid ${WK.line}` }}
          >
            <Settings2 size={15} />
          </button>
        }
      />
      <div className="sticky top-14 z-20 -mb-px border-b px-4 py-2.5" style={{ background: WK.canvas, borderColor: WK.line }}>
        <div className="grid grid-cols-5 gap-1">
          {TABS.map((item) => {
            const active = item.key === tab;
            const Icon = item.icon;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className="rounded-2xl px-1 py-2 text-center transition-colors"
                style={{ background: active ? WK.primary : WK.paper, color: active ? "#FFFFFF" : WK.muted, border: `1px solid ${active ? WK.primary : WK.line}` }}
              >
                <Icon size={16} className="mx-auto" />
                <span className="mt-1 block text-[9px] font-bold leading-3">{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>
      <main className="px-4 pt-3">
        <div className="mb-2.5 flex items-center gap-1.5 text-[10px]" style={{ color: WK.muted }}>
          <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: WK.primary }} />
          {TABS.find((item) => item.key === tab)?.desc}
        </div>
        {tab === "products" ? (
          <ProductsTab
            isSuperAdmin={Boolean(context.data?.member.isSuperAdmin)}
            canManageAgents={Boolean(context.data?.member.canManageAgents)}
          />
        ) : null}
        {tab === "orders" ? <OrdersTab initialOrderId={initialOrderId} /> : null}
        {tab === "inventory" ? <InventoryTab /> : null}
        {tab === "members" ? <MembersTab canManageRoles={Boolean(context.data?.member.isSuperAdmin)} /> : null}
        {tab === "finance" ? <FinanceTab /> : null}
      </main>
      {settingsOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" onClick={() => setSettingsOpen(false)}>
          <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-4 pb-6" onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-[15px] font-bold" style={{ color: WK.ink }}>店铺设置</div>
                <div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>付款说明、客服信息与分销默认</div>
              </div>
              <button type="button" onClick={() => setSettingsOpen(false)} className="grid h-8 w-8 place-items-center rounded-full" style={{ background: WK.canvas }} aria-label="关闭店铺设置">
                <X size={16} style={{ color: WK.muted }} />
              </button>
            </div>
            <SettingsTab isSuperAdmin={Boolean(context.data?.member.isSuperAdmin)} />
          </div>
        </div>
      ) : null}
    </PageShell>
  );
}

function StatStrip({ items, columns = 3, loading = false }: { items: Array<{ label: string; value: number | string; color?: string }>; columns?: 2 | 3 | 4; loading?: boolean }) {
  return (
    <div className={`grid gap-2 ${columns === 2 ? "grid-cols-2" : columns === 4 ? "grid-cols-4" : "grid-cols-3"}`}>
      {items.map((item) => (
        <div key={item.label} className="rounded-2xl px-3 py-2.5" style={{ background: WK.paper }}>
          <div className="text-[18px] font-bold leading-none" style={{ color: item.color || WK.ink }}>{loading ? "—" : item.value}</div>
          <div className="mt-1 text-[9px]" style={{ color: WK.muted }}>{item.label}</div>
        </div>
      ))}
    </div>
  );
}

function ProductEditor({
  product,
  isSuperAdmin,
  onClose,
  onSaved,
}: {
  product?: any;
  isSuperAdmin: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const isEdit = Boolean(product?.key);
  const canEditBasics = isSuperAdmin || !isEdit;
  const [form, setForm] = useState({
    title: product?.master?.title || product?.title || "",
    subtitle: product?.master?.subtitle || product?.subtitle || "",
    category: product?.master?.category || product?.category || "宠物用品",
    badge: product?.master?.badge || product?.badge || "",
    highlights: (product?.card?.highlights || []).join("，"),
    imageUrl: product?.master?.imageUrl || product?.image || "",
    detailImages: (product?.master?.detailImages || product?.detail?.detailImages || []).join("\n"),
    description: product?.master?.description || product?.detail?.description || "",
    shippingMode: product?.master?.shippingMode || "free",
  });
  const [skus, setSkus] = useState<Array<{ skuId?: string; name: string; spec: string; priceCny: string; stockQty: string; maxPurchaseQty: string; isActive: boolean }>>(
    product?.skus?.length
      ? product.skus.map((sku: any) => ({
          skuId: sku.skuId || sku.id,
          name: sku.name || "",
          spec: sku.spec || sku.subtitle || "",
          priceCny: String(sku.priceCny ?? ""),
          stockQty: String(sku.stockQty ?? 0),
          maxPurchaseQty: String(sku.maxPurchaseQty ?? 10),
          isActive: sku.isActive !== false,
        }))
      : [{ name: "默认规格", spec: "1件", priceCny: "", stockQty: "0", maxPurchaseQty: "10", isActive: true }]
  );
  const upload = trpc.wangka.admin.uploadProductImage.useMutation({
    onSuccess: (data) => {
      setForm((current) => ({ ...current, imageUrl: data.url }));
      toast.success("商品主图已上传");
    },
    onError: (error) => toast.error(error.message || "图片上传失败"),
  });
  const save = trpc.wangka.admin.saveProduct.useMutation({
    onSuccess: (data: any) => {
      toast.success(data?.status === "pending_review" ? "已提交确认" : isEdit ? "商品资料已保存" : "商品已上架");
      onSaved();
      onClose();
    },
    onError: (error) => toast.error(error.message || "保存失败"),
  });
  const commission = trpc.commerce.productCommission.useQuery(
    { productKey: product?.key || "" },
    { enabled: isEdit && Boolean(product?.key), retry: 1 }
  );
  const [commissionPct, setCommissionPct] = useState("");
  const [commissionUseDefault, setCommissionUseDefault] = useState(true);
  const saveCommission = trpc.commerce.setProductCommission.useMutation({
    onSuccess: () => {
      toast.success("分销佣金已保存");
      void commission.refetch();
    },
    onError: (error) => toast.error(error.message || "佣金保存失败"),
  });
  const clearCommission = trpc.commerce.clearProductCommission.useMutation({
    onSuccess: () => {
      toast.success("已恢复全局默认分销比例");
      void commission.refetch();
    },
    onError: (error) => toast.error(error.message || "恢复默认失败"),
  });

  useEffect(() => {
    if (!isEdit) return;
    setCommissionPct(String((commission.data?.effectiveCommissionRateBps ?? 0) / 100));
    setCommissionUseDefault(Boolean(commission.data?.isDefault ?? true));
  }, [isEdit, commission.data]);

  const submitCommission = () => {
    if (!product?.key || saveCommission.isPending || clearCommission.isPending) return;
    if (commissionUseDefault) {
      clearCommission.mutate({ productKey: product.key });
      return;
    }
    const value = Number(commissionPct);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      toast.error("佣金比例必须在 0% 到 100% 之间");
      return;
    }
    saveCommission.mutate({
      productKey: product.key,
      commissionRateBps: Math.round(value * 100),
    });
  };

  const previewPrice = Number(skus[0]?.priceCny || 0);
  const previewPct = Number(commissionPct);
  const previewRate = Number.isFinite(previewPct) ? Math.min(100, Math.max(0, previewPct)) : 0;
  const previewDistributor = previewPrice * previewRate / 100;
  const previewOwner = previewPrice - previewDistributor;

  const updateSku = (index: number, patch: Record<string, any>) => {
    setSkus((current) => current.map((sku, i) => (i === index ? { ...sku, ...patch } : sku)));
  };
  const submit = () => {
    if (!form.title.trim()) return toast.error("请输入商品名称");
    if (!form.imageUrl.trim()) return toast.error("请上传或填写商品主图");
    if (!skus.length) return toast.error("至少保留一个规格");
    for (const sku of skus) {
      if (!sku.name.trim()) return toast.error("规格名称不能为空");
      if (!Number.isFinite(Number(sku.priceCny)) || Number(sku.priceCny) <= 0) return toast.error("请输入正确的售价");
      if (!Number.isInteger(Number(sku.stockQty)) || Number(sku.stockQty) < 0) return toast.error("库存必须是非负整数");
    }
    save.mutate({
      productKey: isEdit ? product.key : undefined,
      version: isEdit ? product.master?.version : undefined,
      title: form.title,
      subtitle: form.subtitle,
      category: form.category,
      badge: form.badge,
      highlights: form.highlights.split(/[，,、\n]/).map((item: string) => item.trim()).filter(Boolean).slice(0, 8),
      imageUrl: form.imageUrl,
      detailImages: form.detailImages.split(/\n/).map((item: string) => item.trim()).filter(Boolean).slice(0, 12),
      description: form.description,
      shippingMode: form.shippingMode,
      skus: skus.map((sku) => ({
        skuId: sku.skuId,
        name: sku.name,
        spec: sku.spec,
        priceCny: Number(sku.priceCny),
        stockQty: Number(sku.stockQty),
        preserveStock: true,
        maxPurchaseQty: Number(sku.maxPurchaseQty) || 10,
        isActive: sku.isActive,
      })),
    });
  };

  const input = adminInputClass;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-4 pb-8" onClick={(event) => event.stopPropagation()}>
        <div className="sticky top-0 z-10 -mx-4 -mt-4 mb-3 rounded-t-[28px] border-b bg-white px-4 pb-2.5 pt-3" style={{ borderColor: WK.line }}>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold active:scale-[0.98]" style={{ background: WK.canvas, color: WK.text }} aria-label="返回商品管理">
              <ArrowLeft size={15} />返回
            </button>
            <div className="flex-1 text-center text-[14px] font-bold" style={{ color: WK.ink }}>{isEdit ? "编辑商品" : "新建商品"}</div>
            <div className="w-[58px] shrink-0" />
          </div>
          <div className="mt-1 text-center text-[10px]" style={{ color: WK.muted }}>
            {isSuperAdmin ? "保存后直接上架" : "提交后等待确认，确认后上架"}
          </div>
        </div>
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>商品主图</span>
            <div className="flex gap-2">
              {form.imageUrl ? <img src={form.imageUrl} alt="商品主图" className="h-20 w-20 rounded-xl object-cover" /> : <div className="grid h-20 w-20 place-items-center rounded-xl text-[10px]" style={{ background: WK.canvas, color: WK.subtle }}>未上传</div>}
              {canEditBasics ? (
                <div className="min-w-0 flex-1">
                  <input
                    id="wangka-product-image-upload"
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => upload.mutate({ imageData: String(reader.result || "") });
                      reader.readAsDataURL(file);
                    }}
                  />
                  <label htmlFor="wangka-product-image-upload" className="inline-flex h-8 cursor-pointer items-center rounded-lg px-3 text-[10px] font-semibold" style={{ background: WK.primarySoft, color: WK.primary }}>
                    {upload.isPending ? "上传中…" : "选择图片"}
                  </label>
                  <input value={form.imageUrl} onChange={(event) => setForm((current) => ({ ...current, imageUrl: event.target.value }))} placeholder="或粘贴图片 URL" className={`${input} mt-1 !h-9 !text-[10px]`} />
                  {upload.isPending ? <div className="mt-1 text-[9px]" style={{ color: WK.primary }}>正在压缩并上传到 COS…</div> : null}
                </div>
              ) : (
                <div className="min-w-0 flex-1 rounded-xl px-3 py-2.5 text-[10px] leading-5" style={{ background: WK.canvas, color: WK.muted }}>
                  图片、详情、分类与卖点由更高权限维护；可修改名称和售价。
                </div>
              )}
            </div>
          </label>
          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>商品名称</span>
            <input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} className={input} placeholder="例如：GranataPet 牛肉海鲜成猫主食罐" />
          </label>
          {canEditBasics ? (
            <>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>分类</span>
                  <input value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} className={input} />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>角标</span>
                  <input value={form.badge} onChange={(event) => setForm((current) => ({ ...current, badge: event.target.value }))} className={input} placeholder="例如：新品" />
                </label>
              </div>
              <label className="block">
                <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>副标题</span>
                <input value={form.subtitle} onChange={(event) => setForm((current) => ({ ...current, subtitle: event.target.value }))} className={input} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>卖点（逗号分隔，最多 8 个）</span>
                <input value={form.highlights} onChange={(event) => setForm((current) => ({ ...current, highlights: event.target.value }))} className={input} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>详情图 URL（每行一个，可选）</span>
                <textarea value={form.detailImages} onChange={(event) => setForm((current) => ({ ...current, detailImages: event.target.value }))} className={`${input} min-h-[70px]`} />
              </label>
              <label className="block">
                <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>商品描述</span>
                <textarea value={form.description} onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))} className={`${input} min-h-[80px]`} />
              </label>
            </>
          ) : null}
          <label className="block">
            <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>包邮设置</span>
            <select value={form.shippingMode} onChange={(event) => setForm((current) => ({ ...current, shippingMode: event.target.value }))} className={input}>
              <option value="free">包邮</option>
              <option value="collect">不包邮，运费到付</option>
              <option value="inherit">沿用商品原说明</option>
            </select>
          </label>
          <div className="rounded-2xl p-3" style={{ background: WK.canvas }}>
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[11px] font-bold" style={{ color: WK.ink }}>规格与售价</div>
              <button type="button" onClick={() => setSkus((current) => [...current, { name: `规格 ${current.length + 1}`, spec: "", priceCny: "", stockQty: "0", maxPurchaseQty: "10", isActive: true }])} className="text-[10px] font-semibold" style={{ color: WK.primary }}>+ 添加规格</button>
            </div>
            <div className="space-y-2">
              {skus.map((sku, index) => (
                <div key={index} className="rounded-xl bg-white p-2.5">
                  <div className="flex items-center gap-1.5">
                    <input value={sku.name} onChange={(event) => updateSku(index, { name: event.target.value })} className={`${input} !h-9 min-w-0 flex-1 !text-[11px]`} placeholder="规格名称" />
                    {skus.length > 1 ? <button type="button" onClick={() => setSkus((current) => current.filter((_, i) => i !== index))} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: WK.dangerSoft, color: WK.danger }} aria-label="删除规格"><Trash2 size={13} /></button> : null}
                  </div>
                  <input value={sku.spec} onChange={(event) => updateSku(index, { spec: event.target.value })} className={`${input} mt-1.5 !h-9 !text-[10px]`} placeholder="规格说明，例如 200g/罐" />
                  <div className="mt-1.5 grid grid-cols-3 gap-1.5">
                    <label className="block"><span className="text-[9px]" style={{ color: WK.subtle }}>售价</span><input type="number" min="0" step="0.01" value={sku.priceCny} onChange={(event) => updateSku(index, { priceCny: event.target.value })} className={`${input} !h-9 !text-[11px]`} /></label>
                    <div><span className="text-[9px]" style={{ color: WK.subtle }}>当前库存</span><div className="flex h-9 items-center justify-end rounded-[10px] px-2 text-[11px] font-semibold" style={{ background: WK.paper, color: WK.muted }}>{sku.stockQty || 0} 件</div></div>
                    <label className="block"><span className="text-[9px]" style={{ color: WK.subtle }}>每单限购</span><input type="number" min="1" max="20" step="1" value={sku.maxPurchaseQty} onChange={(event) => updateSku(index, { maxPurchaseQty: event.target.value })} className={`${input} !h-9 !text-[11px]`} /></label>
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[9px] leading-4" style={{ color: WK.subtle }}>售价保存后同步米伴和代理店；库存请在商品列表的快速编辑中修改，避免与库存管理的扫码数量冲突。</p>
          </div>
          {isEdit ? (
            <div className="rounded-2xl p-3" style={{ background: WK.canvas }}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold" style={{ color: WK.ink }}>分销比例</div>
                  <div className="mt-0.5 text-[9px] leading-4" style={{ color: WK.subtle }}>
                    {commission.isLoading
                      ? "正在读取分销设置…"
                      : commission.data?.isDefault
                      ? `当前使用全局默认 ${((commission.data?.defaultCommissionRateBps || 0) / 100).toFixed(2).replace(/\.?0+$/, "")}%`
                      : "已单独设置，米伴和所有代理店同步"}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    value={commissionPct}
                    disabled={commission.isLoading}
                    onChange={(event) => {
                      setCommissionUseDefault(false);
                      setCommissionPct(event.target.value);
                    }}
                    className={`${input} !h-9 !w-20 !text-right !text-[11px]`}
                    aria-label="分销佣金比例"
                  />
                  <span className="text-[11px] font-semibold" style={{ color: WK.muted }}>%</span>
                </div>
              </div>
              <div className="mt-2 rounded-lg px-2 py-1.5 text-[9px] leading-4" style={{ background: WK.paper, color: WK.muted }}>
                按零售价 {money(previewPrice)}：分销商 {money(previewDistributor)} · 旺咔 {money(previewOwner)}
                <div style={{ color: WK.subtle }}>售价高于零售价的差额归分销店；低于零售价由分销店承担。</div>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCommissionUseDefault(true);
                    setCommissionPct(String((commission.data?.defaultCommissionRateBps ?? 0) / 100));
                  }}
                  className="text-[9px] font-semibold"
                  style={{ color: WK.primary }}
                >
                  {commissionUseDefault ? "已使用全局默认" : "恢复全局默认"}
                </button>
                <span className="text-[9px]" style={{ color: WK.subtle }}>{commission.isLoading ? "读取中" : commissionUseDefault ? "保存后不单独覆盖" : "当前为单独设置"}</span>
              </div>
              <button
                type="button"
                disabled={saveCommission.isPending || clearCommission.isPending || commission.isLoading}
                onClick={submitCommission}
                className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold disabled:opacity-50"
                style={{ background: WK.primarySoft, color: WK.primary }}
              >
                <Save size={13} />{commissionUseDefault ? "恢复默认佣金" : "保存佣金"}
              </button>
            </div>
          ) : null}
          <Button className="w-full" loading={save.isPending} disabled={upload.isPending} onClick={submit}>{isEdit ? "保存商品资料" : isSuperAdmin ? "保存并上架" : "提交确认"}</Button>
        </div>
      </div>
    </div>
  );
}

function commissionPctText(bps: number): string {
  return (Number(bps || 0) / 100).toFixed(2).replace(/\.?0+$/, "");
}

const QR_CARD_IMAGE_HOST = "haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com";

// 商品码画布需要同源图片，否则 COS 图片会污染画布导致 toDataURL 失败。
// 这里复用服务端已限定的 COS 商品图代理，只改写白名单内的公开商品图。
function qrCardImageSource(src?: string): string | undefined {
  if (!src) return undefined;
  try {
    const url = new URL(src, window.location.origin);
    if (url.hostname === QR_CARD_IMAGE_HOST) {
      return `/api/miban/export-image?src=${encodeURIComponent(url.toString())}`;
    }
    return url.origin === window.location.origin ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

async function loadQrCardImage(src?: string): Promise<HTMLImageElement | null> {
  if (!src) return null;
  return new Promise((resolve) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    // COS 首次回源偶尔接近 10 秒，留足时间避免下载图丢掉商品图。
    const timer = window.setTimeout(() => resolve(null), 20000);
    image.onload = () => {
      window.clearTimeout(timer);
      resolve(image);
    };
    image.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    image.src = src;
  });
}

function roundedRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapQrCardText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const chars = Array.from(String(text || ""));
  const lines: string[] = [];
  let current = "";
  for (const char of chars) {
    const next = current + char;
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current);
      current = char;
      if (lines.length >= maxLines) break;
    } else {
      current = next;
    }
  }
  if (lines.length < maxLines && current) lines.push(current);
  if (lines.length === maxLines) {
    const rendered = lines.join("");
    if (rendered.length < chars.length) {
      let last = lines[maxLines - 1];
      while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
      lines[maxLines - 1] = `${last}…`;
    }
  }
  return lines;
}

async function buildProductQrCard({
  title,
  brand,
  imageUrl,
  label,
  code,
}: {
  title: string;
  brand?: string;
  imageUrl?: string;
  label: string;
  code: string;
}): Promise<HTMLCanvasElement> {
  const width = 720;
  const height = 1180;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("无法创建商品码图片");

  ctx.fillStyle = "#FFF9F3";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = WK.primary;
  ctx.fillRect(0, 0, width, 132);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 30px -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillText("旺咔宠物 · 商品码", width / 2, 52);
  ctx.fillStyle = "rgba(255,255,255,0.74)";
  ctx.font = "500 14px -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillText(brand ? `${brand} · WANGKA PET SELECT` : "WANGKA PET SELECT", width / 2, 92);

  const image = await loadQrCardImage(qrCardImageSource(imageUrl));
  const imageSize = 220;
  const imageX = (width - imageSize) / 2;
  const imageY = 170;
  ctx.save();
  roundedRectPath(ctx, imageX, imageY, imageSize, imageSize, 28);
  ctx.clip();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(imageX, imageY, imageSize, imageSize);
  if (image) {
    const scale = Math.min(imageSize / image.naturalWidth, imageSize / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    ctx.drawImage(
      image,
      imageX + (imageSize - drawWidth) / 2,
      imageY + (imageSize - drawHeight) / 2,
      drawWidth,
      drawHeight
    );
  } else {
    ctx.fillStyle = WK.muted;
    ctx.font = "600 24px -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";
    ctx.fillText("旺咔宠物", width / 2, imageY + imageSize / 2);
  }
  ctx.restore();
  ctx.strokeStyle = "#EAD3DC";
  ctx.lineWidth = 2;
  roundedRectPath(ctx, imageX, imageY, imageSize, imageSize, 28);
  ctx.stroke();

  let cursorY = 430;
  ctx.fillStyle = WK.ink;
  ctx.textBaseline = "top";
  ctx.font = "700 30px -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";
  for (const line of wrapQrCardText(ctx, title, width - 80, 2)) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += 42;
  }
  ctx.fillStyle = WK.muted;
  ctx.font = "500 20px -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillText(label, width / 2, cursorY + 8);
  cursorY += 54;

  const qrSize = 380;
  const qrX = (width - qrSize) / 2;
  const qrY = cursorY + 20;
  ctx.fillStyle = "#FFFFFF";
  roundedRectPath(ctx, qrX - 20, qrY - 20, qrSize + 40, qrSize + 40, 28);
  ctx.fill();
  ctx.strokeStyle = "#EAD3DC";
  ctx.lineWidth = 2;
  ctx.stroke();
  const qrCanvas = document.createElement("canvas");
  await QRCode.toCanvas(qrCanvas, code, {
    width: qrSize,
    margin: 1,
    errorCorrectionLevel: "H",
    color: { dark: "#4A2B38", light: "#FFFFFF" },
  });
  ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);

  if (image) {
    const center = qrX + qrSize / 2;
    const logoTile = 96;
    const logoImage = 74;
    const logoX = center - logoTile / 2;
    const logoY = qrY + qrSize / 2 - logoTile / 2;
    ctx.save();
    roundedRectPath(ctx, logoX, logoY, logoTile, logoTile, 22);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.strokeStyle = "#F0DDE5";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.clip();
    const scale = Math.min(logoImage / image.naturalWidth, logoImage / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    ctx.drawImage(
      image,
      center - drawWidth / 2,
      qrY + qrSize / 2 - drawHeight / 2,
      drawWidth,
      drawHeight
    );
    ctx.restore();
  }

  cursorY = qrY + qrSize + 42;
  ctx.fillStyle = WK.muted;
  ctx.font = "500 14px ui-monospace, SFMono-Regular, Menlo, monospace";
  for (const line of wrapQrCardText(ctx, code, width - 100, 3)) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += 22;
  }
  ctx.fillStyle = WK.subtle;
  ctx.font = "500 14px -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.fillText("扫码入库 · 旺咔后台商品码", width / 2, height - 42);
  return canvas;
}

function downloadCanvasImage(canvas: HTMLCanvasElement, filename: string) {
  const link = document.createElement("a");
  link.download = filename;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function agentProductTitle(product: any): string {
  return String(product?.card?.title || product?.detail?.title || product?.title || product?.productBasics?.title || product?.key || "未命名商品");
}

function agentProductImage(product: any): string {
  return String(product?.card?.image || product?.skus?.[0]?.image || product?.image || "");
}

function agentProductPrice(product: any): number {
  const value = Number(product?.skus?.[0]?.priceCny ?? product?.priceCny ?? 0);
  return Number.isFinite(value) ? value : 0;
}

function roundMoneyValue(value: number): number {
  return Number(Number(value || 0).toFixed(2));
}

function commissionSplit(price: number, commissionRateBps: number): { agent: number; owner: number } {
  const safePrice = roundMoneyValue(price);
  const rate = Math.min(10000, Math.max(0, Math.round(Number(commissionRateBps) || 0)));
  const agent = roundMoneyValue(safePrice * rate / 10000);
  return { agent, owner: roundMoneyValue(safePrice - agent) };
}

function AgentCommissionSplit({
  price,
  commissionRateBps,
  storeName,
}: {
  price: number;
  commissionRateBps: number;
  storeName: string;
}) {
  const { agent, owner } = commissionSplit(price, commissionRateBps);
  return (
    <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[9px]" style={{ color: WK.muted }}>
      <span>售价 <strong style={{ color: WK.ink }}>{money(price)}</strong></span>
      <span style={{ color: WK.subtle }}>·</span>
      <span>{storeName}得 <strong style={{ color: WK.primary }}>{money(agent)}</strong></span>
      <span style={{ color: WK.subtle }}>·</span>
      <span>旺咔得 <strong style={{ color: WK.ink }}>{money(owner)}</strong></span>
    </div>
  );
}

function AgentProductCommissionEditor({
  product,
  storeDefaultBps,
  manualRateBps,
  saving,
  onSave,
  onCancel,
}: {
  product: any;
  storeDefaultBps: number;
  manualRateBps?: number;
  saving: boolean;
  onSave: (mode: "global" | "manual", commissionRateBps: number) => void;
  onCancel?: () => void;
}) {
  const [mode, setMode] = useState<"global" | "manual">(manualRateBps === undefined ? "global" : "manual");
  const [rate, setRate] = useState(String((manualRateBps ?? storeDefaultBps) / 100));
  const price = agentProductPrice(product);
  const pct = mode === "manual" ? Number(rate) : storeDefaultBps / 100;
  const safePct = Number.isFinite(pct) ? Math.min(100, Math.max(0, pct)) : 0;
  const distributor = price * safePct / 100;
  const owner = price - distributor;
  const submit = () => {
    if (mode === "global") {
      onSave("global", storeDefaultBps);
      return;
    }
    const value = Number(rate);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      toast.error("分佣比例必须在 0% 到 100% 之间");
      return;
    }
    onSave("manual", Math.round(value * 100));
  };
  return (
    <div className="mt-2 rounded-xl bg-white p-2.5" style={{ border: `1px solid ${WK.line}` }}>
      <div className="flex items-center justify-between gap-2">
        <div className="text-[10px] font-bold" style={{ color: WK.ink }}>分佣方式</div>
        {onCancel ? <button type="button" onClick={onCancel} className="text-[9px] font-semibold" style={{ color: WK.muted }}>收起</button> : null}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-1.5 rounded-lg p-1" style={{ background: WK.canvas }}>
        <button
          type="button"
          onClick={() => setMode("global")}
          className="h-8 rounded-md text-[10px] font-semibold"
          style={{ background: mode === "global" ? WK.paper : "transparent", color: mode === "global" ? WK.primary : WK.muted, boxShadow: mode === "global" ? "0 1px 4px rgba(101,58,73,0.08)" : undefined }}
        >
          接受全局
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("manual");
            if (!rate) setRate(String(storeDefaultBps / 100));
          }}
          className="h-8 rounded-md text-[10px] font-semibold"
          style={{ background: mode === "manual" ? WK.paper : "transparent", color: mode === "manual" ? WK.primary : WK.muted, boxShadow: mode === "manual" ? "0 1px 4px rgba(101,58,73,0.08)" : undefined }}
        >
          单独设置
        </button>
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="min-w-0 text-[9px] leading-4" style={{ color: WK.muted }}>
          {mode === "global" ? `按全店统一 ${commissionPctText(storeDefaultBps)}%` : "该商品不再跟随全店统一比例"}
        </div>
        {mode === "manual" ? (
          <div className="flex shrink-0 items-center gap-1">
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              inputMode="decimal"
              value={rate}
              onChange={(event) => setRate(event.target.value)}
              className="h-8 w-16 rounded-md bg-white px-1.5 text-right text-[10px] font-bold outline-none"
              style={{ color: WK.ink, boxShadow: `inset 0 0 0 1px ${WK.line}` }}
              aria-label={`单独分佣比例 ${agentProductTitle(product)}`}
            />
            <span className="text-[10px] font-semibold" style={{ color: WK.muted }}>%</span>
          </div>
        ) : null}
      </div>
      <div className="mt-2 rounded-lg px-2 py-1.5 text-[9px] leading-4" style={{ background: WK.canvas, color: WK.muted }}>
        按主档价 {money(price)}：代理店得 {money(distributor)} · 旺咔得 {money(owner)}
      </div>
      <button
        type="button"
        disabled={saving}
        onClick={submit}
        className="mt-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-lg text-[10px] font-semibold disabled:opacity-50"
        style={{ background: WK.primarySoft, color: WK.primary }}
      >
        <Save size={12} />{saving ? "保存中…" : "保存分佣"}
      </button>
    </div>
  );
}

function AgentAdminPage({ view, onBack }: { view: "commission" | "products"; onBack: () => void }) {
  const utils = trpc.useUtils();
  const [, navigate] = useLocation();
  const [storeId, setStoreId] = useState<number | null>(null);
  const batchOpen = view === "commission";
  const [batchRate, setBatchRate] = useState("");
  const [batchEditKey, setBatchEditKey] = useState<string | null>(null);
  const [batchResult, setBatchResult] = useState<any | null>(null);
  const stores = trpc.wangka.admin.agentStores.useQuery(undefined, { retry: 1 });
  const products = trpc.wangka.admin.agentProducts.useQuery({ storeId: storeId || 0 }, { enabled: Boolean(storeId), retry: 1 });
  const commission = trpc.wangka.admin.agentCommission.useQuery(
    { storeId: storeId || 0 },
    { enabled: Boolean(storeId), retry: 1 }
  );
  const setListing = trpc.wangka.admin.setAgentListing.useMutation({
    onSuccess: () => {
      toast.success("代理上架关系已更新");
      products.refetch();
    },
    onError: (error) => toast.error(error.message || "代理上架失败"),
  });
  const setDefault = trpc.wangka.admin.setAgentCommissionDefault.useMutation({
    onSuccess: () => {
      toast.success("全店统一分佣已保存");
      utils.wangka.admin.agentCommission.invalidate();
    },
    onError: (error) => toast.error(error.message || "全店分佣保存失败"),
  });
  const setProduct = trpc.wangka.admin.setAgentProductCommission.useMutation({
    onSuccess: () => {
      utils.wangka.admin.agentCommission.invalidate();
    },
    onError: (error) => toast.error(error.message || "商品分佣保存失败"),
  });
  const batchSet = trpc.wangka.admin.batchSetAgentCommission.useMutation({
    onSuccess: (data) => {
      setBatchResult(data);
      utils.wangka.admin.agentCommission.invalidate();
    },
    onError: (error) => toast.error(error.message || "批量分佣应用失败"),
  });

  useEffect(() => {
    if (!storeId && stores.data?.length) setStoreId(stores.data[0].id);
  }, [storeId, stores.data]);

  const storeDefaultBps = commission.data?.defaultCommissionRateBps ?? 0;
  const platformDefaultBps = commission.data?.platformDefaultCommissionRateBps ?? 0;
  const hasDefault = Boolean(commission.data?.hasDefault);
  const commissionReady = Boolean(commission.data && commission.data.storeId === storeId);
  const manualMap = useMemo(
    () => new Map((commission.data?.manual || []).map((item: any) => [String(item.productKey), Number(item.commissionRateBps)])),
    [commission.data]
  );
  const productList = products.data || [];
  const manualCount = productList.filter((product: any) => manualMap.has(product.key)).length;
  const globalCount = Math.max(0, productList.length - manualCount);
  const selectedStore = (stores.data || []).find((store: any) => store.id === storeId);
  const isAutoListed = selectedStore?.storeKey === "miban";
  const parsedBatchRate = Number(batchRate);
  const previewGlobalBps =
    batchRate.trim() !== "" && Number.isFinite(parsedBatchRate) && parsedBatchRate >= 0 && parsedBatchRate <= 100
      ? Math.round(parsedBatchRate * 100)
      : storeDefaultBps;
  const previewTotals = useMemo(
    () =>
      productList.reduce(
        (acc: { price: number; agent: number; owner: number }, product: any) => {
          const price = agentProductPrice(product);
          const manualRate = manualMap.get(product.key);
          const rateBps = manualRate !== undefined ? Number(manualRate) : previewGlobalBps;
          const split = commissionSplit(price, rateBps);
          return {
            price: roundMoneyValue(acc.price + price),
            agent: roundMoneyValue(acc.agent + split.agent),
            owner: roundMoneyValue(acc.owner + split.owner),
          };
        },
        { price: 0, agent: 0, owner: 0 }
      ),
    [productList, manualMap, previewGlobalBps]
  );

  useEffect(() => {
    if (!commissionReady) return;
    setBatchRate(String(storeDefaultBps / 100));
  }, [storeId, commission.data?.storeId, commission.data?.defaultCommissionRateBps, storeDefaultBps, commissionReady]);

  const saveDefault = () => {
    if (!storeId || !commissionReady) return;
    if (batchRate.trim() === "") {
      toast.error("请输入全店分佣比例");
      return;
    }
    const value = Number(batchRate);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      toast.error("全店分佣比例必须在 0% 到 100% 之间");
      return;
    }
    setDefault.mutate({ storeId, commissionRateBps: Math.round(value * 100) });
  };

  const saveProduct = (productKey: string, mode: "global" | "manual", commissionRateBps: number) => {
    if (!storeId) return;
    setBatchResult(null);
    setProduct.mutate(
      {
        storeId,
        productKey,
        mode,
        commissionRateBps: mode === "manual" ? commissionRateBps : undefined,
      },
      {
        onSuccess: () => {
          toast.success(mode === "global" ? "已恢复全店统一分佣" : "商品分佣已单独设置");
          setBatchEditKey(null);
        },
      }
    );
  };

  const applyBatch = (resetManual: boolean) => {
    if (!storeId || !commissionReady) return;
    if (batchRate.trim() === "") {
      toast.error("请输入全店分佣比例");
      return;
    }
    const value = Number(batchRate);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      toast.error("全店分佣比例必须在 0% 到 100% 之间");
      return;
    }
    setBatchResult(null);
    batchSet.mutate({
      storeId,
      commissionRateBps: Math.round(value * 100),
      resetManual,
    });
  };

  if (batchOpen) {
    return (
      <PageShell className="pb-10">
        <TopBar title="商家分佣设置" back={onBack} />
        <div className="space-y-3 px-4 pb-8 pt-3">
          {(stores.data || []).length ? (
            <select
              value={storeId || ""}
              onChange={(event) => {
                setStoreId(Number(event.target.value));
                setBatchEditKey(null);
                setBatchResult(null);
              }}
              className={adminInputClass}
            >
              {(stores.data || []).map((store: any) => <option key={store.id} value={store.id}>{store.storeName}（{store.storeKey}）</option>)}
            </select>
          ) : null}
          <div className="rounded-xl px-3 py-2 text-[9px] leading-4" style={{ background: WK.primarySoft, color: WK.primaryDark }}>
            分佣按商品主档零售价计算；代理店不能修改零售价，只能用自己店铺的满减、优惠等活动调整实际成交价。
          </div>
            <div className="rounded-2xl p-3" style={{ background: WK.paper, border: `1px solid ${WK.line}` }}>
              <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: WK.ink }}><SlidersHorizontal size={13} style={{ color: WK.primary }} />全店统一分佣</div>
              <div className="mt-1 text-[9px] leading-4" style={{ color: WK.muted }}>
                {hasDefault ? "该店已单独设置，接受全局的商品自动按此比例。" : `尚未单独设置，当前跟随平台默认 ${commissionPctText(platformDefaultBps)}%。`}
              </div>
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  inputMode="decimal"
                  value={batchRate}
                  onChange={(event) => {
                    setBatchRate(event.target.value);
                    if (batchResult) setBatchResult(null);
                  }}
                  className="h-10 min-w-0 flex-1 rounded-xl bg-white px-3 text-right text-[13px] font-bold outline-none"
                  style={{ color: WK.ink, boxShadow: `inset 0 0 0 1px ${WK.line}` }}
                  aria-label="批量全店分佣比例"
                />
                <span className="text-[12px] font-semibold" style={{ color: WK.muted }}>%</span>
                <button type="button" onClick={saveDefault} disabled={setDefault.isPending || !commissionReady} className="h-10 shrink-0 rounded-xl px-3 text-[10px] font-semibold disabled:opacity-50" style={{ background: WK.primarySoft, color: WK.primary }}>{setDefault.isPending ? "保存中…" : "保存全店分佣"}</button>
              </div>
              <p className="mt-2 text-[9px] leading-4" style={{ color: WK.subtle }}>
                接受全局的商品自动按此比例；单独设置的商品不受影响。批量应用后可继续逐项调整。
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <span className="rounded-full px-2 py-1 text-[9px] font-semibold" style={{ background: WK.primarySoft, color: WK.primary }}>接受全局 {globalCount} 个</span>
                <span className="rounded-full px-2 py-1 text-[9px] font-semibold" style={{ background: WK.warningSoft, color: WK.warning }}>单独设置 {manualCount} 个</span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg px-2 py-1.5" style={{ background: WK.canvas }}>
                <div>
                  <div className="text-[8px]" style={{ color: WK.subtle }}>售价合计</div>
                  <div className="text-[10px] font-bold" style={{ color: WK.ink }}>{money(previewTotals.price)}</div>
                </div>
                <div>
                  <div className="text-[8px]" style={{ color: WK.subtle }}>{selectedStore?.storeName || "代理店"}得</div>
                  <div className="text-[10px] font-bold" style={{ color: WK.primary }}>{money(previewTotals.agent)}</div>
                </div>
                <div>
                  <div className="text-[8px]" style={{ color: WK.subtle }}>旺咔得</div>
                  <div className="text-[10px] font-bold" style={{ color: WK.ink }}>{money(previewTotals.owner)}</div>
                </div>
              </div>
              <p className="mt-1.5 text-[8px] leading-4" style={{ color: WK.subtle }}>金额按主档价预估：接受全局商品按上方比例，单独设置商品按自身比例；活动优惠未计入。</p>
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button type="button" onClick={() => applyBatch(false)} disabled={batchSet.isPending || !commissionReady} className="flex h-10 items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold text-white disabled:opacity-50" style={{ background: WK.primary }}>
                <Save size={14} />{batchSet.isPending ? "应用中…" : "仅更新全局商品"}
              </button>
              <button type="button" onClick={() => applyBatch(true)} disabled={batchSet.isPending || !commissionReady} className="flex h-10 items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold disabled:opacity-50" style={{ background: WK.warningSoft, color: WK.warning }}>
                <RotateCcw size={14} />全部改为接受全局
              </button>
            </div>
            {batchResult ? (
              <div className="rounded-2xl p-3" style={{ background: WK.successSoft }}>
                <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: WK.success }}><CheckCircle2 size={14} />已应用全店统一分佣 {commissionPctText(batchResult.defaultCommissionRateBps)}%</div>
                <div className="mt-1 text-[10px] leading-5" style={{ color: WK.text }}>接受全局 {batchResult.globalProducts} 个，单独设置 {batchResult.manualProducts} 个。</div>
                <div className="text-[9px] leading-4" style={{ color: WK.muted }}>{batchResult.resetManual ? "单独设置已全部清除，所有商品改为接受全局。" : "原有单独设置商品保持不变。"}</div>
              </div>
            ) : null}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <div className="text-[11px] font-bold" style={{ color: WK.ink }}>商品分佣明细</div>
                <div className="text-[9px]" style={{ color: WK.subtle }}>可逐项调整</div>
              </div>
              {products.isLoading || commission.isLoading ? <Loading /> : null}
              <div className="space-y-2">
                {productList.map((product: any) => {
                  const manualRate = manualMap.get(product.key);
                  const isManual = manualRate !== undefined;
                  const rateBps = isManual ? Number(manualRate) : previewGlobalBps;
                  const price = agentProductPrice(product);
                  return (
                    <div key={product.key} className="rounded-2xl border p-2.5" style={{ borderColor: WK.line }}>
                      <div className="flex items-center gap-2">
                        <img src={agentProductImage(product)} alt={agentProductTitle(product)} className="h-12 w-12 rounded-lg object-cover" />
                        <div className="min-w-0 flex-1">
                          <div className="line-clamp-2 text-[11px] font-semibold" style={{ color: WK.text }}>{agentProductTitle(product)}</div>
                          <div className="mt-0.5 text-[9px]" style={{ color: WK.muted }}>分佣 {commissionPctText(rateBps)}%</div>
                          <AgentCommissionSplit price={price} commissionRateBps={rateBps} storeName={selectedStore?.storeName || "代理店"} />
                        </div>
                        <span className="shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold" style={{ background: isManual ? WK.warningSoft : WK.primarySoft, color: isManual ? WK.warning : WK.primary }}>{isManual ? "单独设置" : "接受全局"}</span>
                      </div>
                      <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2" style={{ borderColor: WK.line }}>
                        <button type="button" onClick={() => setBatchEditKey(batchEditKey === product.key ? null : product.key)} className="inline-flex items-center gap-1 text-[9px] font-semibold" style={{ color: WK.primary }}>
                          {batchEditKey === product.key ? <ChevronUp size={12} /> : <ChevronDown size={12} />}调整分佣
                        </button>
                        {isManual ? <button type="button" onClick={() => saveProduct(product.key, "global", storeDefaultBps)} disabled={setProduct.isPending} className="text-[9px] font-semibold" style={{ color: WK.muted }}>恢复全局</button> : null}
                      </div>
                      {batchEditKey === product.key ? (
                        <AgentProductCommissionEditor
                          key={product.key}
                          product={product}
                          storeDefaultBps={storeDefaultBps}
                          manualRateBps={manualRate}
                          saving={setProduct.isPending}
                          onSave={(mode, bps) => saveProduct(product.key, mode, bps)}
                          onCancel={() => setBatchEditKey(null)}
                        />
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
        </div>
      </PageShell>
    );
  }

  return (
    <PageShell className="pb-10">
      <TopBar title="代理商品管理" back={onBack} />
      <div className="space-y-3 px-4 pb-8 pt-3">
        {(stores.data || []).length ? (
          <select value={storeId || ""} onChange={(event) => setStoreId(Number(event.target.value))} className={adminInputClass}>
            {(stores.data || []).map((store: any) => <option key={store.id} value={store.id}>{store.storeName}（{store.storeKey}）</option>)}
          </select>
        ) : null}
        <div className="rounded-xl px-3 py-2 text-[9px] leading-4" style={{ background: WK.primarySoft, color: WK.primaryDark }}>
          零售价由商品主档统一，代理店只读且不能改价；代理店只能通过自己店铺的满减、优惠等活动调整实际成交价。
        </div>
        <button type="button" onClick={() => navigate(wkPath("/admin/agent-commission"))} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold" style={{ background: WK.primarySoft, color: WK.primaryDark }}>
          <SlidersHorizontal size={14} />商家分佣设置
        </button>
        <div className="space-y-2">
          {!stores.isLoading && !(stores.data || []).length ? <EmptyState title="还没有可代理的子品牌门店" description="新建其他子品牌门店后，可在这里勾选旺咔商品同步上架。" /> : null}
          {products.isLoading ? <Loading /> : null}
          {Boolean(storeId) && !products.isLoading && !productList.length ? <EmptyState title="没有可代理商品" description="商品上架后即可被代理。" /> : null}
          {productList.map((product: any) => {
            const manualRate = manualMap.get(product.key);
            const isManual = manualRate !== undefined;
            const effectiveRate = isManual ? Number(manualRate) : storeDefaultBps;
            const price = agentProductPrice(product);
            return (
              <section key={product.key} className="rounded-2xl border p-2.5" style={{ borderColor: WK.line }}>
                <div className="flex items-center gap-2">
                  <img src={agentProductImage(product)} alt={agentProductTitle(product)} className="h-12 w-12 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <div className="line-clamp-2 text-[11px] font-semibold" style={{ color: WK.text }}>{agentProductTitle(product)}</div>
                    <div className="mt-0.5 text-[9px]" style={{ color: WK.muted }}>{product.brand} · {product.skus?.length || 0} 个规格</div>
                    <AgentCommissionSplit price={price} commissionRateBps={effectiveRate} storeName={selectedStore?.storeName || "代理店"} />
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="rounded-full px-2 py-0.5 text-[9px] font-semibold" style={{ background: isManual ? WK.warningSoft : WK.primarySoft, color: isManual ? WK.warning : WK.primary }}>{isManual ? `单独设置 ${commissionPctText(effectiveRate)}%` : `接受全局 ${commissionPctText(effectiveRate)}%`}</span>
                      {!isAutoListed && !product.listed ? <span className="rounded-full px-2 py-0.5 text-[9px] font-semibold" style={{ background: WK.canvas, color: WK.muted }}>未代理</span> : null}
                    </div>
                  </div>
                  {isAutoListed ? (
                    <span className="shrink-0 rounded-full px-3 py-1.5 text-[10px] font-semibold" style={{ background: WK.successSoft, color: WK.success }}>自动同步</span>
                  ) : (
                    <button type="button" onClick={() => setListing.mutate({ storeId: storeId!, productKey: product.key, active: !product.listed })} disabled={setListing.isPending} className="shrink-0 rounded-full px-3 py-1.5 text-[10px] font-semibold" style={{ background: product.listed ? WK.successSoft : WK.primarySoft, color: product.listed ? WK.success : WK.primary }}>{product.listed ? "已代理" : "勾选代理"}</button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </PageShell>
  );
}

export function WangkaAgentCommissionPage() {
  const [, navigate] = useLocation();
  return <AgentAdminPage view="commission" onBack={() => navigate(wkPath("/admin?tab=products"))} />;
}

export function WangkaAgentProductsPage() {
  const [, navigate] = useLocation();
  return <AgentAdminPage view="products" onBack={() => navigate(wkPath("/admin?tab=products"))} />;
}

function ProductsTab({ isSuperAdmin, canManageAgents }: { isSuperAdmin: boolean; canManageAgents: boolean }) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const products = trpc.wangka.admin.products.useQuery(undefined, { retry: 1 });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const quickBaseRef = useRef<Record<string, { stock: number; price: number }>>({});
  const [quickEditKey, setQuickEditKey] = useState<string | null>(null);
  const [quickSavingKey, setQuickSavingKey] = useState<string | null>(null);
  const [editMenuKey, setEditMenuKey] = useState<string | null>(null);
  const [qr, setQr] = useState<{ title: string; image?: string; brand?: string; items: { label: string; code: string }[] } | null>(null);
  const [qrDownloading, setQrDownloading] = useState<string | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [editor, setEditor] = useState<{ product?: any } | null>(null);
  const [agentMenuOpen, setAgentMenuOpen] = useState(false);

  useEffect(() => {
    if (!qr) return;
    // 弹窗打开即预热同源商品图，点击下载时画布可直接取到。
    void loadQrCardImage(qrCardImageSource(qr.image));
  }, [qr]);

  const setStock = trpc.wangka.admin.setStock.useMutation({
    onSuccess: () => {
      utils.wangka.admin.products.invalidate();
      utils.wangka.admin.summary.invalidate();
      utils.wangka.admin.movements.invalidate();
    },
    onError: (error) => toast.error(error.message || "库存更新失败"),
  });
  const saveProduct = trpc.wangka.admin.saveProduct.useMutation({
    onSuccess: () => utils.wangka.admin.products.invalidate(),
    onError: (error) => toast.error(error.message || "价格更新失败"),
  });
  const toggle = trpc.wangka.admin.toggleActive.useMutation({
    onSuccess: (_data, variables) => {
      toast.success(variables.isActive ? "已上架" : "已下架，米伴和代理店同步隐藏");
      utils.wangka.admin.products.invalidate();
    },
    onError: (error) => toast.error(error.message || "操作失败"),
  });
  const review = trpc.wangka.admin.reviewProduct.useMutation({
    onSuccess: () => { toast.success("审核结果已保存"); utils.wangka.admin.products.invalidate(); },
    onError: (error) => toast.error(error.message || "审核失败"),
  });
  const agentStores = trpc.wangka.admin.agentStores.useQuery(undefined, { enabled: canManageAgents, retry: 1 });
  const primaryAgentStore = useMemo(
    () => (agentStores.data || []).find((store: any) => store.storeKey === "miban") || agentStores.data?.[0],
    [agentStores.data]
  );
  const primaryAgentStoreId = primaryAgentStore?.id ?? 0;
  const agentCommission = trpc.wangka.admin.agentCommission.useQuery(
    { storeId: primaryAgentStoreId || 1 },
    { enabled: canManageAgents, retry: 1 }
  );
  const agentManualMap = useMemo(
    () => new Map((agentCommission.data?.manual || []).map((item: any) => [String(item.productKey), Number(item.commissionRateBps)])),
    [agentCommission.data]
  );
  const agentDefaultBps = agentCommission.data?.defaultCommissionRateBps ?? 0;

  const beginQuickEdit = (product: any) => {
    const nextStock: Record<string, string> = {};
    const nextPrice: Record<string, string> = {};
    for (const sku of product.skus || []) {
      const key = `${product.key}:${sku.id}`;
      nextStock[key] = String(sku.stockQty);
      nextPrice[key] = String(sku.priceCny);
      quickBaseRef.current[key] = { stock: Number(sku.stockQty), price: Number(sku.priceCny) };
    }
    setDrafts((current) => ({ ...current, ...nextStock }));
    setPriceDrafts((current) => ({ ...current, ...nextPrice }));
    setQuickEditKey(product.key);
  };

  const saveQuickEdit = async (product: any) => {
    if (quickSavingKey) return;
    const changes = (product.skus || []).map((sku: any) => {
      const key = `${product.key}:${sku.id}`;
      const stock = drafts[key] ?? String(sku.stockQty);
      const price = priceDrafts[key] ?? String(sku.priceCny);
      const base = quickBaseRef.current[key] ?? { stock: Number(sku.stockQty), price: Number(sku.priceCny) };
      return {
        sku,
        stock,
        price,
        baseStock: base.stock,
        basePrice: base.price,
        stockDirty: Number(stock) !== base.stock,
        priceDirty: Number(price) !== base.price,
      };
    });
    for (const item of changes) {
      const stock = Number(item.stock);
      const price = Number(item.price);
      if (!Number.isInteger(stock) || stock < 0) {
        toast.error(`请输入正确的库存：${item.sku.name}`);
        return;
      }
      if (!Number.isFinite(price) || price <= 0) {
        toast.error(`请输入正确的价格：${item.sku.name}`);
        return;
      }
    }
    const stockChanges = changes.filter((item: any) => item.stockDirty);
    const priceChanges = changes.filter((item: any) => item.priceDirty);
    if (!stockChanges.length && !priceChanges.length) {
      setQuickEditKey(null);
      return;
    }
    const stockConflict = stockChanges.find((item: any) => Number(item.sku.stockQty) !== item.baseStock);
    if (stockConflict) {
      toast.error(`「${stockConflict.sku.name}」库存已被扫码更新为 ${stockConflict.sku.stockQty} 件，请返回列表刷新后再修改`);
      return;
    }
    setQuickSavingKey(product.key);
    try {
      for (const item of stockChanges) {
        await setStock.mutateAsync({
          productKey: product.key,
          skuId: item.sku.id,
          stockQty: Number(item.stock),
          expectedStock: item.baseStock,
          note: "旺咔后台快捷编辑库存",
        });
      }
      if (priceChanges.length) {
        await saveProduct.mutateAsync({
          productKey: product.key,
          version: product.master?.version,
          title: product.master?.title || product.title,
          subtitle: product.master?.subtitle || product.subtitle || "",
          category: product.master?.category || product.category || "宠物用品",
          badge: product.master?.badge || product.badge || "",
          highlights: product.highlights || [],
          imageUrl: product.master?.imageUrl || product.image,
          detailImages: product.master?.detailImages || [],
          description: product.master?.description || "",
          shippingMode: product.master?.shippingMode || "free",
          skus: changes.map((item: any) => ({
            skuId: item.sku.id,
            name: item.sku.name,
            spec: item.sku.spec || "",
            priceCny: Number(item.price),
            stockQty: item.stockDirty ? Number(item.stock) : Number(item.sku.stockQty),
            maxPurchaseQty: item.sku.maxPurchaseQty || 10,
            unitLabel: item.sku.unitLabel || "件",
            netContentText: item.sku.netContentText || "",
            imageUrl: item.sku.image || "",
            isActive: Boolean(item.sku.isActive),
          })),
        });
      }
      setQuickEditKey(null);
      const savedParts = [
        stockChanges.length ? "库存" : "",
        priceChanges.length ? "价格" : "",
      ].filter(Boolean);
      toast.success(`${savedParts.join("与")}已保存`);
    } catch (error: any) {
      toast.error(error?.message || "保存失败，请重试");
    } finally {
      setQuickSavingKey(null);
    }
  };

  const downloadQrCard = async (item: { label: string; code: string }) => {
    if (!qr || qrDownloading) return;
    setQrDownloading(item.code);
    try {
      const canvas = await buildProductQrCard({
        title: qr.title,
        brand: qr.brand,
        imageUrl: qr.image,
        label: item.label,
        code: item.code,
      });
      const safeName = `${qr.title}-${item.label}`.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 80);
      downloadCanvasImage(canvas, `${safeName}-商品码.png`);
      toast.success("商品码图片已下载");
    } catch (error: any) {
      toast.error(error?.message || "商品码图片下载失败，请重试");
    } finally {
      setQrDownloading(null);
    }
  };

  const productList = products.data || [];
  const pending = productList.filter((product: any) => product.master?.status === "pending_review");
  const productCount = productList.length;
  const skuCount = productList.reduce((sum: number, product: any) => sum + product.skus.length, 0);

  return (
    <div className="space-y-3">
      <div
        className="rounded-2xl px-3 py-2.5"
        style={{ background: WK.paper, border: `1px solid ${WK.line}`, boxShadow: "0 4px 14px rgba(101,58,73,0.05)" }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex items-baseline gap-1">
              <span className="text-[16px] font-bold leading-none" style={{ color: WK.ink }}>{products.isLoading ? "—" : productCount}</span>
              <span className="text-[9px]" style={{ color: WK.muted }}>商品</span>
            </div>
            <span className="h-3 w-px" style={{ background: WK.line }} />
            <div className="flex items-baseline gap-1">
              <span className="text-[16px] font-bold leading-none" style={{ color: WK.primary }}>{products.isLoading ? "—" : skuCount}</span>
              <span className="text-[9px]" style={{ color: WK.muted }}>规格</span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setCreateMenuOpen((open) => !open);
                  setAgentMenuOpen(false);
                }}
                className="inline-flex h-8 items-center justify-center gap-1 rounded-full px-3 text-[11px] font-semibold text-white active:scale-[0.98]"
                style={{ background: WK.primary }}
                aria-haspopup="menu"
                aria-expanded={createMenuOpen}
              >
                <Plus size={12} />新建商品<ChevronDown size={12} />
              </button>
              {createMenuOpen ? (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setCreateMenuOpen(false)} />
                  <div className="absolute right-0 top-full z-40 mt-1 w-[150px] overflow-hidden rounded-xl bg-white" style={{ border: `1px solid ${WK.line}`, boxShadow: "0 12px 30px rgba(74,43,56,0.14)" }}>
                    <button type="button" onClick={() => { setCreateMenuOpen(false); navigate(wkPath("/admin/barcodes")); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-[11px] font-semibold" style={{ color: WK.text }}><Barcode size={14} style={{ color: WK.primary }} />绑定条形码</button>
                  </div>
                </>
              ) : null}
            </div>
            {canManageAgents ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setAgentMenuOpen((open) => !open);
                    setCreateMenuOpen(false);
                  }}
                  className="inline-flex h-8 items-center justify-center gap-1 rounded-full px-3 text-[11px] font-semibold active:scale-[0.98]"
                  style={{ background: WK.primarySoft, color: WK.primaryDark }}
                  aria-haspopup="menu"
                  aria-expanded={agentMenuOpen}
                >
                  <ShieldCheck size={12} />代理商家<ChevronDown size={12} />
                </button>
                {agentMenuOpen ? (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setAgentMenuOpen(false)} />
                    <div role="menu" className="absolute right-0 top-full z-40 mt-1 w-[176px] overflow-hidden rounded-xl bg-white p-1" style={{ border: `1px solid ${WK.line}`, boxShadow: "0 12px 30px rgba(74,43,56,0.14)" }}>
                      <button type="button" role="menuitem" onClick={() => { setAgentMenuOpen(false); navigate(wkPath("/admin/agent-commission")); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold active:bg-[#FBF6F8]" style={{ color: WK.text }}>
                        <SlidersHorizontal size={13} style={{ color: WK.primary }} />商家分佣设置
                      </button>
                      <button type="button" role="menuitem" onClick={() => { setAgentMenuOpen(false); navigate(wkPath("/admin/agent-products")); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold active:bg-[#FBF6F8]" style={{ color: WK.text }}>
                        <ShieldCheck size={13} style={{ color: WK.primary }} />代理商品管理
                      </button>
                    </div>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {pending.length ? (
        <section className="rounded-[22px] p-3.5" style={{ background: WK.warningSoft }}>
          <div className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: WK.warning }}><ShieldCheck size={14} />待确认 {pending.length} 个</div>
          <div className="mt-2 space-y-2">
            {pending.map((product: any) => (
              <div key={product.key} className="flex items-center gap-2 rounded-xl bg-white p-2">
                <img src={product.image} alt={product.title} className="h-10 w-10 rounded-lg object-cover" />
                <div className="min-w-0 flex-1"><div className="truncate text-[11px] font-semibold" style={{ color: WK.text }}>{product.title}</div><div className="text-[9px]" style={{ color: WK.muted }}>旺咔提交 · v{product.master?.version}</div></div>
                {isSuperAdmin ? <><button type="button" onClick={() => review.mutate({ productKey: product.key, approve: true })} className="rounded-full px-2.5 py-1 text-[10px] font-semibold text-white" style={{ background: WK.success }}>通过</button><button type="button" onClick={() => review.mutate({ productKey: product.key, approve: false })} className="rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ background: WK.dangerSoft, color: WK.danger }}>驳回</button></> : <span className="text-[9px]" style={{ color: WK.muted }}>等待总店审核</span>}
              </div>
            ))}
          </div>
        </section>
      ) : null}
      {products.isLoading ? <Loading /> : null}
      {!products.isLoading && !productList.length ? <EmptyState title="还没有商品" description="点击新建商品，添加第一个商品。" /> : null}
      {productList.map((product: any) => {
        const isPending = product.master?.status === "pending_review";
        const statusLabel = isPending ? "待总店确认" : product.master?.status === "on_sale" ? "在售" : "已下架";
        const quickManualBps = agentManualMap.get(String(product.key));
        const quickRateBps = quickManualBps !== undefined ? Number(quickManualBps) : agentDefaultBps;
        const quickRateText = canManageAgents
          ? (agentCommission.isLoading ? "分佣…" : `分佣 ${commissionPctText(quickRateBps)}%`)
          : "分佣 —";
        return (
          <section key={product.key} className="rounded-[22px]" style={{ background: WK.paper, boxShadow: quickEditKey === product.key ? `0 0 0 1.5px ${WK.primarySoft}` : undefined }}>
            <div className="flex gap-2.5 p-3">
              <img src={product.image} alt={product.title} className="h-14 w-14 rounded-xl object-cover" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold" style={{ color: WK.primary }}>{product.brand} · {product.badge || "商品"}</span>
                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold" style={{ background: isPending ? WK.warningSoft : product.master?.status === "on_sale" ? WK.successSoft : WK.canvas, color: isPending ? WK.warning : product.master?.status === "on_sale" ? WK.success : WK.muted }}>{statusLabel}</span>
                </div>
                <div className="mt-0.5 line-clamp-2 text-[12px] font-bold leading-5" style={{ color: WK.ink }}>{product.title}</div>
              </div>
              <div className="shrink-0">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      if (quickSavingKey === product.key) return;
                      if (quickEditKey === product.key) {
                        void saveQuickEdit(product);
                        return;
                      }
                      setEditMenuKey(editMenuKey === product.key ? null : product.key);
                    }}
                    disabled={quickSavingKey === product.key}
                    className="grid h-8 w-8 place-items-center rounded-full disabled:opacity-60"
                    style={{ background: WK.primarySoft, color: WK.primary }}
                    aria-label={quickEditKey === product.key ? "保存快捷编辑" : "编辑商品"}
                    aria-haspopup="menu"
                    aria-expanded={editMenuKey === product.key}
                    title={quickEditKey === product.key ? "保存快捷编辑" : "编辑商品"}
                  >
                    {quickSavingKey === product.key ? <RefreshCw size={14} className="animate-spin" /> : quickEditKey === product.key ? <Save size={14} /> : <Pencil size={13} />}
                  </button>
                  {quickEditKey !== product.key && editMenuKey === product.key ? (
                    <>
                      <div className="fixed inset-0 z-30" onClick={() => setEditMenuKey(null)} />
                      <div role="menu" className="absolute right-0 top-full z-40 mt-1 w-[148px] overflow-hidden rounded-xl bg-white p-1" style={{ border: `1px solid ${WK.line}`, boxShadow: "0 12px 30px rgba(74,43,56,0.14)" }}>
                        <button type="button" role="menuitem" onClick={() => { setEditMenuKey(null); beginQuickEdit(product); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold active:bg-[#FBF6F8]" style={{ color: WK.text }}>
                          <Pencil size={13} style={{ color: WK.primary }} />快速编辑
                        </button>
                        <button type="button" role="menuitem" onClick={() => { setEditMenuKey(null); setEditor({ product }); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold active:bg-[#FBF6F8]" style={{ color: WK.text }}>
                          <Settings2 size={13} style={{ color: WK.primary }} />详细编辑
                        </button>
                        <button type="button" role="menuitem" onClick={() => { setEditMenuKey(null); setQr({ title: product.master?.title || product.title, image: product.master?.imageUrl || product.image, brand: product.brand, items: (product.skus || []).map((sku: any) => ({ label: sku.name, code: `WANGKA|${product.key}|${sku.id}` })) }); }} className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[11px] font-semibold active:bg-[#FBF6F8]" style={{ color: WK.text }}>
                          <QrCode size={13} style={{ color: WK.primary }} />商品二维码
                        </button>
                      </div>
                    </>
                  ) : null}
                </div>
              </div>
            </div>
            <div className="rounded-b-[22px] border-t px-3 pb-2 pt-1" style={{ borderColor: quickEditKey === product.key ? "#EAB7CB" : "#F3D7E1", background: quickEditKey === product.key ? "#F9DCE8" : "#FDF0F5" }}>
              {product.skus.map((sku: any) => {
                const draftKey = `${product.key}:${sku.id}`;
                const draft = drafts[draftKey] ?? String(sku.stockQty);
                const priceDraft = priceDrafts[draftKey] ?? String(sku.priceCny);
                const editing = quickEditKey === product.key;
                return (
                  <div key={sku.id} className="flex items-center gap-1.5 border-b py-1.5 first:pt-0 last:border-b-0 last:pb-0" style={{ borderColor: WK.line }}>
                    <div className="min-w-0 flex-1 truncate text-[10px] font-semibold" style={{ color: WK.text }} title={sku.name}>{sku.name}</div>
                    <button
                      type="button"
                      disabled={!editing}
                      onClick={() => toggle.mutate({ productKey: product.key, skuId: sku.id, isActive: !sku.isActive })}
                      className="inline-flex h-6 shrink-0 items-center justify-center rounded-full px-1.5 text-[9px] font-semibold active:scale-[0.98] disabled:cursor-default"
                      style={{ background: sku.isActive ? WK.successSoft : WK.dangerSoft, color: sku.isActive ? WK.success : WK.danger }}
                      aria-label={`${sku.isActive ? "下架" : "上架"} ${sku.name}`}
                    >
                      {sku.isActive ? "已上架" : "已下架"}
                    </button>
                    {editing ? (
                      <div className="flex h-6 w-[64px] shrink-0 items-center rounded-md px-1" style={{ background: WK.paper, boxShadow: `inset 0 0 0 1px ${WK.line}` }}>
                        <input type="number" inputMode="numeric" min={0} value={draft} onChange={(event) => setDrafts((current) => ({ ...current, [draftKey]: event.target.value }))} className="min-w-0 flex-1 bg-transparent text-right text-[10px] font-bold outline-none" style={{ color: WK.ink }} aria-label={`库存 ${sku.name}`} />
                        <span className="ml-0.5 text-[8px]" style={{ color: WK.subtle }}>件</span>
                      </div>
                    ) : (
                      <div className="w-[64px] shrink-0 text-right text-[10px] font-bold" style={{ color: WK.ink }}>{sku.stockQty}<span className="ml-0.5 text-[8px] font-normal" style={{ color: WK.subtle }}>件</span></div>
                    )}
                    <div className="flex w-[104px] shrink-0 items-center justify-end gap-1">
                      {editing ? (
                        <div className="flex h-6 w-[56px] shrink-0 items-center rounded-md px-1" style={{ background: WK.paper, boxShadow: `inset 0 0 0 1px ${WK.line}` }}>
                          <span className="text-[8px]" style={{ color: WK.subtle }}>¥</span>
                          <input type="number" inputMode="decimal" min={0} step="0.01" value={priceDraft} onChange={(event) => setPriceDrafts((current) => ({ ...current, [draftKey]: event.target.value }))} className="min-w-0 flex-1 bg-transparent text-right text-[10px] font-bold outline-none" style={{ color: WK.ink }} aria-label={`价格 ${sku.name}`} />
                        </div>
                      ) : (
                        <div className="min-w-0 flex-1 text-right text-[10px] font-bold" style={{ color: WK.primary }}>{money(sku.priceCny)}</div>
                      )}
                      <span className="w-[44px] shrink-0 text-right text-[9px] font-semibold" style={{ color: WK.muted }} title="分佣统一在代理商家设置">{quickRateText}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      {editor ? <ProductEditor product={editor.product} isSuperAdmin={isSuperAdmin} onClose={() => setEditor(null)} onSaved={() => utils.wangka.admin.products.invalidate()} /> : null}
      {qr ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-6" onClick={() => setQr(null)}>
          <div className="max-h-[82vh] w-full max-w-sm overflow-y-auto rounded-[26px] bg-white p-5 text-center" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center gap-3 text-left">
              {qr.image ? (
                <img src={qr.image} alt={qr.title} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              ) : (
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-xl" style={{ background: WK.primarySoft, color: WK.primary }}><QrCode size={22} /></div>
              )}
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-[12px] font-semibold" style={{ color: WK.text }}>{qr.title}</div>
                <div className="mt-0.5 text-[9px]" style={{ color: WK.muted }}>{qr.brand || "旺咔宠物"} · 商品码</div>
              </div>
            </div>
            {qr.items.map((item, index) => (
              <div key={item.code} className={index ? "mt-3 border-t pt-3" : "mt-3"} style={{ borderColor: WK.line }}>
                <div className="relative mx-auto w-fit rounded-2xl border p-3" style={{ borderColor: WK.line }}>
                  <QRCodeSVG value={item.code} size={qr.items.length > 1 ? 150 : 200} level="H" fgColor={WK.ink} />
                  {qr.image ? (
                    <div
                      className="absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-xl bg-white p-1"
                      style={{ width: qr.items.length > 1 ? 34 : 44, height: qr.items.length > 1 ? 34 : 44, boxShadow: "0 1px 4px rgba(74,43,56,0.12)" }}
                      aria-hidden="true"
                    >
                      <img src={qr.image} alt="" className="h-full w-full rounded-lg object-contain" />
                    </div>
                  ) : null}
                </div>
                <div className="mt-2 text-[11px] font-semibold" style={{ color: WK.text }}>{item.label}</div>
                <div className="mt-1 break-all rounded-lg px-2 py-1.5 text-[10px]" style={{ background: WK.canvas, color: WK.muted }}>{item.code}</div>
                <button
                  type="button"
                  onClick={() => downloadQrCard(item)}
                  disabled={qrDownloading !== null}
                  className="mt-2 inline-flex h-8 items-center justify-center gap-1 rounded-full px-3 text-[10px] font-semibold text-white disabled:opacity-60"
                  style={{ background: WK.primary }}
                >
                  {qrDownloading === item.code ? <RefreshCw size={12} className="animate-spin" /> : <Download size={12} />}
                  {qrDownloading === item.code ? "生成中…" : "下载商品码"}
                </button>
              </div>
            ))}
            <p className="mt-2 text-[10px] leading-4" style={{ color: WK.subtle }}>这是系统内部商品二维码，不是包装上的厂家条形码。下载的图片带商品图、名称与规格，打印贴在商品外箱上可用于入库；厂家条形码请到“绑定条形码”里扫码录入。</p>
            <Button className="mt-3 w-full" onClick={() => setQr(null)}>关闭</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function ChannelOrdersSheet({ onClose }: { onClose: () => void }) {
  const orders = trpc.wangka.admin.channelOrders.useQuery(undefined, { retry: 1 });
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" onClick={onClose}>
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-4 pb-8" onClick={(event) => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div><div className="text-[15px] font-bold" style={{ color: WK.ink }}>米伴渠道订单</div><div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>米伴卖出的旺咔商品订单，只读同步；发货仍由旺咔处理</div></div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full" style={{ background: WK.canvas }} aria-label="关闭"><X size={16} style={{ color: WK.muted }} /></button>
        </div>
        {orders.isLoading ? <Loading /> : null}
        {!orders.isLoading && !(orders.data || []).length ? <EmptyState title="米伴渠道还没有旺咔商品订单" description="米伴卖出旺咔商品后，会自动归到旺咔门店，并在这里显示。" /> : null}
        <div className="space-y-2">
          {(orders.data || []).map((order: any) => (
            <div key={order.id} className="rounded-2xl border p-3" style={{ borderColor: WK.line }}>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] font-semibold" style={{ color: WK.text }}>{order.globalOrderNo}</span>
                <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: WK.blueSoft, color: WK.blue }}>{order.statusLabel}</span>
              </div>
              <div className="mt-2 space-y-1.5">
                {(order.items || []).map((item: any) => (
                  <div key={item.id} className="flex items-center gap-2">
                    {item.imageUrl ? <img src={item.imageUrl} alt={item.name} className="h-9 w-9 rounded-lg object-cover" /> : null}
                    <div className="min-w-0 flex-1"><div className="truncate text-[10px] font-semibold" style={{ color: WK.text }}>{item.name}</div><div className="text-[9px]" style={{ color: WK.muted }}>{money(item.priceCny)} × {item.qty}</div></div>
                    <span className="text-[10px] font-semibold" style={{ color: WK.text }}>{money(item.subtotalCny)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2 text-[9px]" style={{ borderColor: WK.line, color: WK.subtle }}>
                <span className="min-w-0 truncate">{order.receiverName} · {order.receiverPhone} · {formatDate(order.createdAt, true)}</span>
                <button type="button" onClick={() => window.open(order.legacyUrl, "_blank", "noopener,noreferrer")} className="shrink-0 rounded-full px-2 py-1 font-semibold" style={{ background: WK.primarySoft, color: WK.primary }}>打开米伴原单</button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function OrdersTab({ initialOrderId }: { initialOrderId?: number | null }) {
  const utils = trpc.useUtils();
  const [status, setStatus] = useState("all");
  const [selectedId, setSelectedId] = useState<number | null>(initialOrderId ?? null);
  const [channelOpen, setChannelOpen] = useState(false);

  useEffect(() => {
    if (!initialOrderId) return;
    setSelectedId(initialOrderId);
  }, [initialOrderId]);

  const orders = trpc.wangka.admin.orders.useQuery({ status }, { retry: 1 });
  const summary = trpc.wangka.admin.summary.useQuery(undefined, { retry: 1 });
  const orderCount = (orders.data || []).length;

  return (
    <div className="space-y-3">
      <StatStrip loading={summary.isLoading} columns={2} items={[
        { label: "待确认收款", value: summary.data?.proofSubmitted ?? 0, color: WK.blue },
        { label: "待发货", value: summary.data?.paid ?? 0, color: WK.primary },
        { label: "取消申请", value: summary.data?.refundRequested ?? 0, color: WK.warning },
        { label: "已发货", value: summary.data?.shipped ?? 0, color: WK.accent },
      ]} />
      <div className="flex items-center gap-2 rounded-2xl px-3 py-2" style={{ background: WK.paper }}>
        <span className="shrink-0 text-[10px]" style={{ color: WK.muted }}>订单状态</span>
        <select
          value={status}
          onChange={(event) => setStatus(event.target.value)}
          className="h-8 min-w-0 flex-1 rounded-lg border bg-white px-2 text-[11px] font-semibold outline-none"
          style={{ borderColor: WK.line, color: WK.text }}
        >
          {ORDER_FILTERS.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}
        </select>
        <span className="shrink-0 text-[10px]" style={{ color: WK.subtle }}>{orders.isLoading ? "读取中" : `${orderCount} 笔`}</span>
      </div>
      <button type="button" onClick={() => setChannelOpen(true)} className="flex w-full items-center justify-between rounded-2xl px-3 py-2.5 text-left" style={{ background: WK.blueSoft, color: WK.blue }}>
        <span className="flex items-center gap-1.5 text-[11px] font-semibold"><Truck size={14} />米伴渠道订单</span>
        <span className="text-[9px]">米伴卖出旺咔商品 · 只读查看</span>
      </button>
      {orders.isLoading ? <Loading /> : null}
      {!orders.isLoading && orderCount === 0 ? (
        <EmptyState title="还没有旺咔商城订单" description="顾客在旺咔商城下单后，会实时出现在这里。" />
      ) : null}
      {(orders.data || []).map((order: any) => {
        const meta = ORDER_STATUS_META[order.status] || { label: order.status, color: WK.muted, bg: "#F6EFF2" };
        const items = order.items || [];
        const itemCount = items.reduce((sum: number, item: any) => sum + item.qty, 0);
        const itemNames = items.map((item: any) => item.name).join("、");
        const walletSummary = getMibanOrderWalletPaymentSummary(order);
        return (
          <button key={order.id} type="button" onClick={() => setSelectedId(order.id)} className="w-full rounded-[20px] p-3.5 text-left" style={{ background: WK.paper }}>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[11px] font-semibold" style={{ color: WK.text }}>{order.orderNo}</span>
              <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ color: meta.color, background: meta.bg }}>{meta.label}</span>
            </div>
            <div className="mt-2 flex items-start gap-2.5">
              <div className="flex shrink-0 -space-x-2">
                {items.slice(0, 2).map((item: any) => (
                  <img key={item.id} src={item.imageUrl} alt={item.name} className="h-10 w-10 rounded-lg border-2 border-white object-cover" />
                ))}
                {items.length > 2 ? <span className="grid h-10 w-10 place-items-center rounded-lg border-2 border-white text-[9px] font-bold" style={{ background: WK.canvas, color: WK.muted }}>+{items.length - 2}</span> : null}
              </div>
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-[11px] font-semibold leading-4" style={{ color: WK.text }}>{itemNames || "商品"}</div>
                <div className="mt-1 truncate text-[10px]" style={{ color: WK.muted }}>{order.receiverName || order.userName} · {order.receiverPhone}</div>
                <div className="mt-0.5 line-clamp-1 text-[9px]" style={{ color: WK.subtle }}>{order.receiverAddress}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-[14px] font-bold" style={{ color: WK.primary }}>{order.totalCny}</div>
                <div className="mt-1 text-[9px]" style={{ color: WK.subtle }}>{itemCount} 件</div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2 text-[9px]" style={{ borderColor: WK.line, color: WK.subtle }}>
              <span>{formatDate(order.createdAt, true)}</span>
              <span className="flex min-w-0 items-center gap-1.5">
                {walletSummary ? <span className="shrink-0 rounded-full px-1.5 py-0.5 font-semibold" style={{ background: WK.successSoft, color: WK.success }}>钱包支付</span> : null}
                {order.trackingNo ? <span className="truncate">物流 {order.trackingNo}</span> : null}
              </span>
            </div>
          </button>
        );
      })}
      {selectedId ? <OrderDetailSheet id={selectedId} onClose={() => setSelectedId(null)} onChanged={() => { utils.wangka.admin.orders.invalidate(); utils.wangka.admin.summary.invalidate(); }} /> : null}
      {channelOpen ? <ChannelOrdersSheet onClose={() => setChannelOpen(false)} /> : null}
    </div>
  );
}

type OrderAction = "cancel" | "markRefunded" | "revoke" | "delete";

function OrderInfoRow({ label, value }: { label: string; value: any }) {
  if (value == null || value === "") return null;
  return (
    <div className="flex items-start justify-between gap-3 py-1 text-[10px]">
      <span className="shrink-0" style={{ color: WK.muted }}>{label}</span>
      <span className="min-w-0 text-right font-semibold" style={{ color: WK.text }}>{value}</span>
    </div>
  );
}

function orderWalletPaidCny(order: any): number {
  const payments = Array.isArray(order?.walletPayments) ? order.walletPayments : [];
  return Math.round(payments.reduce((sum: number, payment: any) => sum + Number(payment?.cnyValue || 0), 0) * 100) / 100;
}

function orderOfflineRefundCny(order: any): number {
  const total = Number(order?.totalCny || 0);
  return Math.max(0, Math.round((total - orderWalletPaidCny(order)) * 100) / 100);
}

function orderHasPaymentEvidence(order: any): boolean {
  return Boolean(order?.paidAt) || Boolean(order?.hasPaymentProof) || orderWalletPaidCny(order) > 0;
}

function refundStatusText(order: any): string {
  const status = String(order?.refundStatus || "");
  if (status === "refunded") return "已退款";
  if (status === "not_required") return "无需退款";
  if (status === "pending") return "退款处理中";
  if (["cancelled", "revoked"].includes(String(order?.status || "")) && !orderHasPaymentEvidence(order)) return "无需退款";
  return ["cancelled", "revoked"].includes(String(order?.status || "")) ? "退款未登记" : "未退款";
}

function refundMethodText(method: unknown, order?: any): string {
  const key = String(method || "");
  if (key === "wallet") return "旺咔钱包原币退回";
  if (key === "offline") return "线下原路退款";
  if (key === "mixed") return "钱包退回 + 线下退款";
  if (key === "none") return "无";
  if (!key && order && ["cancelled", "revoked"].includes(String(order?.status || "")) && !orderHasPaymentEvidence(order)) return "无";
  return "未登记";
}

function OrderActionSheet({
  action,
  order,
  initialNote = "",
  onClose,
  onChanged,
  onDeleted,
}: {
  action: OrderAction;
  order: any;
  initialNote?: string;
  onClose: () => void;
  onChanged: () => void;
  onDeleted?: () => void;
}) {
  const [note, setNote] = useState(initialNote);
  const [offlineConfirmed, setOfflineConfirmed] = useState(false);
  const walletPaid = orderWalletPaidCny(order);
  const offlineCny = orderOfflineRefundCny(order);
  const needsOfflineConfirmation =
    ["cancel", "markRefunded"].includes(action) &&
    (order.status !== "pending_payment" || walletPaid > 0) &&
    offlineCny > 0.005;

  const finish = (deleted = false) => {
    onChanged();
    if (deleted) onDeleted?.();
    else onClose();
  };

  const cancel = trpc.wangka.admin.cancel.useMutation({
    onSuccess: () => {
      toast.success(order.status === "pending_payment" ? "订单已取消" : "订单已取消，退款已登记");
      finish();
    },
    onError: (error) => toast.error(error.message || "取消订单失败"),
  });
  const markRefunded = trpc.wangka.admin.markRefunded.useMutation({
    onSuccess: () => {
      toast.success("退款已完成登记");
      finish();
    },
    onError: (error) => toast.error(error.message || "登记退款失败"),
  });
  const revoke = trpc.wangka.admin.revoke.useMutation({
    onSuccess: () => {
      toast.success("订单已撤销，现在可以删除");
      finish();
    },
    onError: (error) => toast.error(error.message || "撤销订单失败"),
  });
  const remove = trpc.wangka.admin.delete.useMutation({
    onSuccess: () => {
      toast.success("订单已删除");
      finish(true);
    },
    onError: (error) => toast.error(error.message || "删除订单失败"),
  });

  const pending = cancel.isPending || markRefunded.isPending || revoke.isPending || remove.isPending;
  const copy: Record<OrderAction, { title: string; description: string; confirm: string }> = {
    cancel: {
      title: order.status === "refund_requested" ? "同意取消并退款" : "取消订单",
      description: "取消后订单不可恢复。旺咔钱包付款会原币退回；非钱包付款需确认已完成原路退款。",
      confirm: order.status === "pending_payment" ? "确认取消" : "确认取消并退款",
    },
    markRefunded: {
      title: "登记退款完成",
      description: "用于历史取消单或线下退款单。钱包未退部分会自动原币退回，登记后才可以撤销订单。",
      confirm: "确认已退款",
    },
    revoke: {
      title: "撤销订单",
      description: "撤销后订单作废，不能再恢复；撤销后才能删除。退款未完成的订单不能撤销。",
      confirm: "确认撤销",
    },
    delete: {
      title: "删除订单",
      description: "删除后后台列表不再显示，账务与退款流水保留用于审计。只有已撤销订单可以删除。",
      confirm: "确认删除",
    },
  };
  const current = copy[action];

  function submit() {
    if (action === "cancel") {
      cancel.mutate({ id: order.id, note: note.trim(), offlineRefundConfirmed: offlineConfirmed });
      return;
    }
    if (action === "markRefunded") {
      markRefunded.mutate({ id: order.id, note: note.trim(), offlineRefundConfirmed: offlineConfirmed });
      return;
    }
    if (action === "revoke") {
      revoke.mutate({ id: order.id, note: note.trim() });
      return;
    }
    remove.mutate({ id: order.id });
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/45" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wangka-order-action-title"
        className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-5 pb-6"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full"
              style={{
                background: action === "delete" ? WK.dangerSoft : action === "revoke" ? WK.warningSoft : WK.primarySoft,
                color: action === "delete" ? WK.danger : action === "revoke" ? WK.warning : WK.primary,
              }}
            >
              {action === "delete" ? <Trash2 size={20} /> : action === "revoke" ? <Undo2 size={20} /> : action === "markRefunded" ? <CircleDollarSign size={20} /> : <Ban size={20} />}
            </span>
            <div className="min-w-0">
              <h2 id="wangka-order-action-title" className="text-[16px] font-black" style={{ color: WK.ink }}>{current.title}</h2>
              <p className="mt-0.5 truncate text-[10px]" style={{ color: WK.muted }}>{order.orderNo} · {money(order.totalCny)}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: WK.canvas }} aria-label="关闭">
            <X size={16} style={{ color: WK.muted }} />
          </button>
        </div>

        <p className="mt-4 text-[11px] leading-5" style={{ color: WK.text }}>{current.description}</p>

        {action === "cancel" || action === "markRefunded" ? (
          <div className="mt-3 rounded-2xl border p-3" style={{ borderColor: WK.line }}>
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: WK.muted }}>订单金额</span>
              <span className="font-semibold" style={{ color: WK.ink }}>{money(order.totalCny)}</span>
            </div>
            {walletPaid > 0 ? (
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span style={{ color: WK.muted }}>旺咔钱包退回</span>
                <span className="font-semibold" style={{ color: WK.success }}>{money(walletPaid)}</span>
              </div>
            ) : null}
            {offlineCny > 0.005 && (order.status !== "pending_payment" || walletPaid > 0) ? (
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span style={{ color: WK.muted }}>非钱包付款</span>
                <span className="font-semibold" style={{ color: WK.warning }}>{money(offlineCny)}</span>
              </div>
            ) : null}
            {order.status === "pending_payment" && walletPaid <= 0 ? (
              <div className="mt-2 text-[10px]" style={{ color: WK.subtle }}>该订单尚未付款，取消后不会产生退款。</div>
            ) : null}
          </div>
        ) : null}

        {needsOfflineConfirmation ? (
          <label className="mt-3 flex items-start gap-2 rounded-2xl p-3 text-[11px] leading-5" style={{ background: WK.warningSoft, color: WK.text }}>
            <input
              type="checkbox"
              checked={offlineConfirmed}
              onChange={(event) => setOfflineConfirmed(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0"
            />
            <span>已确认客户未付款，或已完成原路退款 {money(offlineCny)}</span>
          </label>
        ) : null}

        {action !== "delete" ? (
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder={action === "revoke" ? "撤销备注（选填）" : "处理备注（选填）"}
            maxLength={200}
            rows={2}
            className="mt-3 w-full resize-none rounded-2xl px-3 py-2.5 text-[11px] leading-5 outline-none"
            style={{ border: `1px solid ${WK.line}`, color: WK.ink, background: "#FFFFFF" }}
          />
        ) : null}

        <div className="mt-4 flex gap-2">
          <Button kind="quiet" className="flex-1" onClick={onClose}>暂不操作</Button>
          <Button
            kind={action === "delete" ? "danger" : "primary"}
            className="flex-1"
            loading={pending}
            disabled={needsOfflineConfirmation && !offlineConfirmed}
            onClick={submit}
          >
            {current.confirm}
          </Button>
        </div>
      </div>
    </div>
  );
}

function OrderDetailSheet({ id, onClose, onChanged }: { id: number; onClose: () => void; onChanged: () => void }) {
  const utils = trpc.useUtils();
  const detail = trpc.wangka.admin.orderDetail.useQuery({ id }, { retry: 1 });
  const [trackingNo, setTrackingNo] = useState("");
  const [trackingCompany, setTrackingCompany] = useState("");
  const [noLogistics, setNoLogistics] = useState(false);
  const [refundNote, setRefundNote] = useState("");
  const [action, setAction] = useState<OrderAction | null>(null);
  const order: any = detail.data;
  const meta = order ? ORDER_STATUS_META[order.status] : null;
  const walletSummary = order ? getMibanOrderWalletPaymentSummary(order) : null;
  const refundStatus = String(order?.refundStatus || "");
  const refundReadyToRevoke =
    ["refunded", "not_required"].includes(refundStatus) ||
    (["cancelled", "revoked"].includes(String(order?.status || "")) && !orderHasPaymentEvidence(order));

  useEffect(() => {
    if (!order) return;
    setTrackingNo(String(order.trackingNo || ""));
    setTrackingCompany(String(order.trackingCompany || ""));
    setNoLogistics(false);
  }, [order?.id, order?.trackingNo, order?.trackingCompany]);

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
  const resolveRefund = trpc.wangka.admin.resolveRefund.useMutation({
    onSuccess: (data: any) => {
      toast.success(data?.rejected ? "已驳回取消申请" : "退款申请已处理");
      setRefundNote("");
      refresh();
    },
    onError: (error) => toast.error(error.message || "退款审核失败"),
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
                {order.trackingCompany ? <span style={{ color: WK.muted }}> · {order.trackingCompany}</span> : null}
              </div>
            ) : null}
            {["cancelled", "revoked"].includes(order.status) || refundStatus !== "none" ? (
              <div className="rounded-2xl border p-3" style={{ borderColor: WK.line }}>
                <div className="text-[12px] font-semibold" style={{ color: WK.ink }}>售后状态</div>
                <div className="mt-1.5">
                  <OrderInfoRow label="退款状态" value={refundStatusText(order)} />
                  <OrderInfoRow label="退款方式" value={refundMethodText(order.refundMethod, order)} />
                  <OrderInfoRow label="退款金额" value={Number(order.refundAmountCny || 0) > 0 ? money(order.refundAmountCny) : "—"} />
                  <OrderInfoRow label="退款时间" value={order.refundedAt ? formatDate(order.refundedAt, true) : "—"} />
                  <OrderInfoRow label="退款备注" value={order.refundNote || "—"} />
                  <OrderInfoRow label="取消时间" value={order.cancelledAt ? formatDate(order.cancelledAt, true) : "—"} />
                  <OrderInfoRow label="撤销时间" value={order.revokedAt ? formatDate(order.revokedAt, true) : "—"} />
                  <OrderInfoRow label="撤销备注" value={order.revokeNote || "—"} />
                  <OrderInfoRow label="删除时间" value={order.deletedAt ? formatDate(order.deletedAt, true) : "—"} />
                </div>
              </div>
            ) : null}
            {order.status === "refund_requested" ? (
              <div className="rounded-2xl p-3" style={{ background: WK.warningSoft, border: `1px solid ${WK.warning}33` }}>
                <div className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: WK.warning }}>
                  <RotateCcw size={14} /> 取消申请
                </div>
                <div className="mt-1.5 text-[11px] leading-5" style={{ color: WK.text }}>原因：{order.refundReason || "未填写"}</div>
                <div className="text-[10px]" style={{ color: WK.muted }}>申请时间：{formatDate(order.refundRequestedAt, true)}</div>
                <div className="mt-1 text-[10px]" style={{ color: WK.muted }}>
                  退款拆分：钱包 {money(orderWalletPaidCny(order))} · 非钱包 {money(orderOfflineRefundCny(order))}
                </div>
                <textarea
                  value={refundNote}
                  onChange={(event) => setRefundNote(event.target.value)}
                  placeholder="处理备注（选填）"
                  maxLength={200}
                  rows={2}
                  className="mt-2 w-full resize-none rounded-xl px-3 py-2 text-[11px] outline-none"
                  style={{ border: `1px solid ${WK.line}`, color: WK.ink, background: "#FFFFFF" }}
                />
                <div className="mt-2 flex gap-2">
                  <Button
                    kind="quiet"
                    className="flex-1"
                    loading={resolveRefund.isPending}
                    onClick={() => resolveRefund.mutate({ id, approve: false, note: refundNote.trim() })}
                  >
                    驳回申请
                  </Button>
                  <Button
                    className="flex-1"
                    loading={resolveRefund.isPending}
                    onClick={() => setAction("cancel")}
                  >
                    同意取消并退款
                  </Button>
                </div>
                <p className="mt-1.5 text-[9px] leading-4" style={{ color: WK.subtle }}>钱包付款自动原币退回；非钱包付款需在下一步确认已完成原路退款。</p>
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
                <div className="space-y-2">
                  <WaybillScanField
                    trackingNo={trackingNo}
                    onTrackingNoChange={setTrackingNo}
                    company={trackingCompany}
                    onCompanyChange={setTrackingCompany}
                    couriers={WAYBILL_COURIERS}
                    companyMode="select"
                    companyPlaceholder="快递公司（可选）"
                    placeholder="物流单号（可扫码）"
                    inputStyle={inputStyle}
                    theme={{ primary: WK.primary, primarySoft: WK.primarySoft, text: WK.text, muted: WK.muted, subtle: WK.subtle, line: WK.line, success: WK.success }}
                    brandLogo={WK_BRAND_LOGO}
                    brandTitle="旺卡发货扫描"
                    allowNoLogistics
                    noLogistics={noLogistics}
                    onNoLogisticsChange={setNoLogistics}
                  />
                  <Button
                    className="w-full"
                    loading={ship.isPending}
                    onClick={() => ship.mutate({
                      id,
                      trackingNo: noLogistics ? "" : trackingNo.trim(),
                      trackingCompany: noLogistics ? "" : trackingCompany.trim(),
                    })}
                  >
                    {noLogistics ? "无需物流，直接发货" : "发货"}
                  </Button>
                </div>
              ) : null}
              {order.status === "shipped" ? (
                <AutoConfirmCountdown
                  shippedAt={order.shippedAt}
                  onConfirm={() => complete.mutate({ id })}
                  confirming={complete.isPending}
                  accent={WK.accent}
                  accentSoft={WK.accentSoft}
                />
              ) : null}
              {["pending_payment", "proof_submitted", "paid"].includes(order.status) ? (
                <Button kind="danger" className="w-full" onClick={() => setAction("cancel")}>
                  <Ban size={15} /> {order.status === "pending_payment" ? "取消订单" : "取消订单并退款"}
                </Button>
              ) : null}
              {order.status === "cancelled" ? (
                refundReadyToRevoke ? (
                  <Button kind="quiet" className="w-full" onClick={() => setAction("revoke")}>
                    <Undo2 size={15} /> 撤销订单
                  </Button>
                ) : (
                  <div className="space-y-2 rounded-2xl p-3" style={{ background: WK.warningSoft }}>
                    <p className="text-[10px] leading-5" style={{ color: WK.warning }}>退款未完成，不能撤销订单。请先登记退款或完成原路退款。</p>
                    <Button kind="ghost" className="w-full" onClick={() => setAction("markRefunded")}>
                      <CircleDollarSign size={15} /> 登记退款完成
                    </Button>
                  </div>
                )
              ) : null}
              {order.status === "revoked" ? (
                <Button kind="danger" className="w-full" onClick={() => setAction("delete")}>
                  <Trash2 size={15} /> 删除订单
                </Button>
              ) : null}
              {order.status === "completed" ? (
                <p className="text-center text-[10px]" style={{ color: WK.subtle }}>该订单已结束，无需进一步操作</p>
              ) : null}
            </div>
          </div>
        )}
      </div>
      {action && order ? (
        <OrderActionSheet
          action={action}
          order={order}
          initialNote={refundNote}
          onClose={() => setAction(null)}
          onChanged={refresh}
          onDeleted={onClose}
        />
      ) : null}
    </div>
  );
}

const FINANCE_PAID_STATUSES = new Set(["paid", "shipped", "completed"]);
type FinancePeriod = 7 | 30 | 90;
type FinanceLedgerKind = "all" | "order" | "account";

type FinanceLedgerRow = {
  key: string;
  kind: "order" | "account";
  dateKey: string;
  sortAt: number;
  title: string;
  subtitle: string;
  amount: number;
  amountText: string;
  tone: "income" | "expense" | "pending";
  image?: string;
  orderId?: number;
  time: string;
};

function financeDateKey(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") {
    const text = value.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(text) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(text)) {
      return text.slice(0, 10);
    }
  }
  const date = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Shanghai",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value || "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function financeShiftKey(key: string, days: number): string {
  const [year, month, day] = key.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month || 1) - 1, day || 1, 4));
  date.setUTCDate(date.getUTCDate() + days);
  return financeDateKey(date);
}

function financeSortValue(value: unknown): number {
  if (!value) return 0;
  if (typeof value === "string") {
    const text = value.trim();
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(text) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(text)) {
      return Date.parse(`${text.slice(0, 10)}T${text.slice(11, 19)}+08:00`) || 0;
    }
  }
  const time = new Date(String(value)).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function financeDayLabel(key: string): string {
  if (!key) return "";
  const date = new Date(`${key}T12:00:00+08:00`);
  if (Number.isNaN(date.getTime())) return key;
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "long",
    day: "numeric",
    weekday: "short",
  }).format(date).replace(/(周[一二三四五六日])$/, " $1");
}

function financeShortDay(key: string): string {
  return key ? `${Number(key.slice(5, 7))}/${Number(key.slice(8, 10))}` : "";
}

function financeClock(value: unknown): string {
  if (!value) return "";
  if (typeof value === "string") {
    const text = value.trim();
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(text) && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(text)) {
      return text.slice(11, 16);
    }
  }
  return formatDate(value, true).split(" ")[1] || formatDate(value, true);
}

function financeCustomerKey(order: any): string {
  return String(order?.userId || order?.userPhone || order?.receiverPhone || order?.orderNo || order?.id || "guest");
}

function financeDelta(current: number, previous: number): { text: string; positive: boolean } {
  if (!previous) {
    return current > 0
      ? { text: "较上期新增", positive: true }
      : { text: "较上期持平", positive: true };
  }
  const change = Math.round(((current - previous) / previous) * 100);
  return {
    text: `较上期 ${change > 0 ? "+" : ""}${change}%`,
    positive: change >= 0,
  };
}

function FinanceTab() {
  const utils = trpc.useUtils();
  const [period, setPeriod] = useState<FinancePeriod>(7);
  const [ledgerKind, setLedgerKind] = useState<FinanceLedgerKind>("all");
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null);
  const ordersQuery = trpc.wangka.admin.orders.useQuery({ status: "all" }, { retry: 1 });
  const storesQuery = trpc.commerce.stores.useQuery(undefined, { retry: 1 });
  const store = ((storesQuery.data as any[]) || []).find((item: any) => item.storeKey === "wangka");
  const accountQuery = trpc.commerce.storeAccount.useQuery(
    { storeId: store?.id ?? 0, limit: 100 },
    { enabled: Boolean(store?.id), retry: 1 }
  );

  const allOrders: any[] = Array.isArray(ordersQuery.data) ? ordersQuery.data as any[] : [];
  const accountEntries: any[] = Array.isArray((accountQuery.data as any)?.entries)
    ? (accountQuery.data as any).entries
    : [];
  const today = financeDateKey(new Date());
  const since = financeShiftKey(today, -(period - 1));
  const previousUntil = financeShiftKey(since, -1);
  const previousSince = financeShiftKey(previousUntil, -(period - 1));

  const paidOrders = allOrders.filter((order) => FINANCE_PAID_STATUSES.has(String(order.status)));
  const paidKey = (order: any) => financeDateKey(order.paidAt || order.createdAt);
  const inPeriod = (order: any) => {
    const key = paidKey(order);
    return key >= since && key <= today;
  };
  const inPreviousPeriod = (order: any) => {
    const key = paidKey(order);
    return key >= previousSince && key <= previousUntil;
  };
  const sumAmount = (list: any[]) => list.reduce((sum, order) => sum + Number(order.totalCny || 0), 0);
  const uniqueCustomers = (list: any[]) => new Set(list.map(financeCustomerKey)).size;

  const todayOrders = paidOrders.filter((order) => paidKey(order) === today);
  const yesterdayOrders = paidOrders.filter((order) => paidKey(order) === financeShiftKey(today, -1));
  const todayRevenue = sumAmount(todayOrders);
  const yesterdayRevenue = sumAmount(yesterdayOrders);
  const todayCustomers = uniqueCustomers(todayOrders);
  const todayAverage = todayOrders.length ? todayRevenue / todayOrders.length : 0;
  const todayDelta = todayRevenue - yesterdayRevenue;

  const periodOrders = paidOrders.filter(inPeriod);
  const previousOrders = paidOrders.filter(inPreviousPeriod);
  const periodRevenue = sumAmount(periodOrders);
  const previousRevenue = sumAmount(previousOrders);
  const periodCustomers = uniqueCustomers(periodOrders);
  const previousCustomers = uniqueCustomers(previousOrders);
  const periodAverage = periodOrders.length ? periodRevenue / periodOrders.length : 0;
  const previousAverage = previousOrders.length ? previousRevenue / previousOrders.length : 0;

  const trendDays = Array.from({ length: 7 }, (_, index) => {
    const key = financeShiftKey(today, index - 6);
    const orders = paidOrders.filter((order) => paidKey(order) === key);
    return {
      key,
      label: financeShortDay(key),
      amount: sumAmount(orders),
      count: orders.length,
    };
  });
  const trendMax = Math.max(1, ...trendDays.map((day) => day.amount));
  const trendTotal = trendDays.reduce((sum, day) => sum + day.amount, 0);

  const statusStats = ORDER_FILTERS.filter((item) => item.key !== "all").map((item) => {
    const orders = allOrders.filter((order) => order.status === item.key);
    return {
      ...item,
      count: orders.length,
      amount: sumAmount(orders),
      color: ORDER_STATUS_META[item.key]?.color || WK.muted,
      bg: ORDER_STATUS_META[item.key]?.bg || WK.canvas,
    };
  });
  const statusMax = Math.max(1, ...statusStats.map((item) => item.count));

  const productMap = new Map<string, { key: string; name: string; image: string; qty: number; revenue: number }>();
  for (const order of periodOrders) {
    for (const item of order.items || []) {
      const key = String(item.productKey || item.name || item.id || "product");
      const current = productMap.get(key) || {
        key,
        name: String(item.name || "商品"),
        image: String(item.imageUrl || ""),
        qty: 0,
        revenue: 0,
      };
      const qty = Number(item.qty || 0);
      current.qty += qty;
      current.revenue += Number(item.subtotalCny || 0) || Number(item.priceCny || 0) * qty;
      if (!current.image && item.imageUrl) current.image = String(item.imageUrl);
      productMap.set(key, current);
    }
  }
  const topProducts = Array.from(productMap.values()).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
  const topProductMax = Math.max(1, ...topProducts.map((product) => product.revenue));

  const customerOrderCounts = new Map<string, number>();
  for (const order of periodOrders) {
    const key = financeCustomerKey(order);
    customerOrderCounts.set(key, (customerOrderCounts.get(key) || 0) + 1);
  }
  const repeatCustomers = Array.from(customerOrderCounts.values()).filter((count) => count >= 2).length;
  const repeatRate = periodCustomers ? Math.round((repeatCustomers / periodCustomers) * 100) : 0;
  const firstPaidDates = new Map<string, string>();
  for (const order of paidOrders) {
    const key = financeCustomerKey(order);
    const date = paidKey(order);
    if (!firstPaidDates.has(key) || date < (firstPaidDates.get(key) || "")) firstPaidDates.set(key, date);
  }
  const newCustomers = Array.from(customerOrderCounts.keys()).filter((key) => (firstPaidDates.get(key) || "") >= since).length;
  const ordersPerCustomer = periodCustomers ? periodOrders.length / periodCustomers : 0;

  const orderLedgerRows: FinanceLedgerRow[] = allOrders
    .filter((order) => {
      const key = financeDateKey(order.paidAt || order.createdAt);
      return key >= since && key <= today;
    })
    .map((order) => {
      const status = String(order.status || "");
      const meta = ORDER_STATUS_META[status] || { label: status, color: WK.muted, bg: WK.canvas };
      const items = order.items || [];
      const itemCount = items.reduce((sum: number, item: any) => sum + Number(item.qty || 0), 0);
      const amount = Number(order.totalCny || 0);
      const tone: FinanceLedgerRow["tone"] = FINANCE_PAID_STATUSES.has(status)
        ? "income"
        : status === "refund_requested"
          ? "expense"
          : "pending";
      const at = order.paidAt || order.createdAt;
      return {
        key: `order-${order.id}`,
        kind: "order",
        dateKey: financeDateKey(at),
        sortAt: financeSortValue(at),
        title: `${meta.label} · ${items[0]?.name || "商城订单"}`,
        subtitle: `${order.orderNo || ""} · ${order.receiverName || order.userName || "顾客"} · ${itemCount}件`,
        amount,
        amountText: tone === "income" ? `+${money(amount)}` : tone === "expense" ? `-${money(amount)}` : money(amount),
        tone,
        image: items[0]?.imageUrl || "",
        orderId: Number(order.id),
        time: financeClock(at),
      };
    });

  const accountLedgerRows: FinanceLedgerRow[] = accountEntries
    .filter((entry) => {
      const key = financeDateKey(entry.createdAt);
      return key >= since && key <= today;
    })
    .map((entry) => {
      const amount = Number(entry.amount || 0);
      const tone: FinanceLedgerRow["tone"] = amount >= 0 ? "income" : "expense";
      return {
        key: `account-${entry.id}`,
        kind: "account",
        dateKey: financeDateKey(entry.createdAt),
        sortAt: financeSortValue(entry.createdAt),
        title: STORE_ACCOUNT_EVENT_LABEL[entry.eventType] || entry.eventType || "店铺账户流水",
        subtitle: entry.note ? `店铺账户 · ${entry.note}` : "店铺账户流水",
        amount,
        amountText: `${amount >= 0 ? "+" : "-"}${money(Math.abs(amount))}`,
        tone,
        time: financeClock(entry.createdAt),
      };
    });

  const allLedgerRows = [...orderLedgerRows, ...accountLedgerRows].sort((a, b) => b.sortAt - a.sortAt);
  const ledgerRows = allLedgerRows
    .filter((row) => ledgerKind === "all" || row.kind === ledgerKind)
    .slice(0, 40);
  const ledgerGroups = new Map<string, FinanceLedgerRow[]>();
  for (const row of ledgerRows) {
    const group = ledgerGroups.get(row.dateKey) || [];
    group.push(row);
    ledgerGroups.set(row.dateKey, group);
  }

  const refreshing = ordersQuery.isFetching || accountQuery.isFetching;
  const refresh = () => {
    void utils.wangka.admin.orders.invalidate();
    void utils.wangka.admin.summary.invalidate();
    void utils.commerce.storeAccount.invalidate();
  };

  const periodMetrics = [
    { label: "成交金额", value: money(periodRevenue), delta: financeDelta(periodRevenue, previousRevenue) },
    { label: "支付订单", value: `${periodOrders.length} 笔`, delta: financeDelta(periodOrders.length, previousOrders.length) },
    { label: "付款客户", value: `${periodCustomers} 人`, delta: financeDelta(periodCustomers, previousCustomers) },
    { label: "客单价", value: money(periodAverage), delta: financeDelta(periodAverage, previousAverage) },
  ];

  return (
    <div className="space-y-3">
      <section className="relative overflow-hidden rounded-[24px] p-4 text-white" style={{ background: "linear-gradient(135deg, #8E2450 0%, #B83367 62%, #D55382 100%)" }}>
        <div className="pointer-events-none absolute -right-9 -top-10 h-36 w-36 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-14 right-12 h-28 w-28 rounded-full bg-white/5" />
        <div className="relative">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-white/80">
              <CalendarDays size={13} />今日账目 · {financeDayLabel(today)}
            </div>
            <button
              type="button"
              onClick={refresh}
              disabled={refreshing}
              aria-label="刷新账目"
              className="grid h-7 w-7 place-items-center rounded-full bg-white/10 text-white/85 disabled:opacity-50"
            >
              <RefreshCw size={13} className={refreshing ? "animate-spin" : ""} />
            </button>
          </div>
          <div className="mt-4 text-[10px] text-white/70">今日成交</div>
          <div className="mt-1 text-[34px] font-bold leading-none tracking-tight">{money(todayRevenue)}</div>
          <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-1 text-[9px] text-white/85">
            {todayDelta >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
            {todayDelta === 0 ? "与昨日持平" : `较昨日 ${todayDelta > 0 ? "+" : "-"}${money(Math.abs(todayDelta))}`}
          </div>
          <div className="mt-4 grid grid-cols-3 divide-x divide-white/20 border-t border-white/20 pt-3">
            <div className="px-2 first:pl-0">
              <div className="text-[18px] font-bold leading-none">{todayCustomers}</div>
              <div className="mt-1 text-[9px] text-white/65">付款客户</div>
            </div>
            <div className="px-3">
              <div className="text-[18px] font-bold leading-none">{todayOrders.length}</div>
              <div className="mt-1 text-[9px] text-white/65">支付订单</div>
            </div>
            <div className="pl-3">
              <div className="text-[18px] font-bold leading-none">{money(todayAverage)}</div>
              <div className="mt-1 text-[9px] text-white/65">客单价</div>
            </div>
          </div>
        </div>
      </section>

      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[13px] font-bold" style={{ color: WK.ink }}>
          <ChartColumn size={15} style={{ color: WK.primary }} />经营分析
        </div>
        <div className="flex rounded-full p-0.5" style={{ background: WK.paper, border: `1px solid ${WK.line}` }}>
          {([7, 30, 90] as FinancePeriod[]).map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setPeriod(days)}
              className="rounded-full px-2.5 py-1 text-[9px] font-semibold"
              style={{ background: period === days ? WK.primary : "transparent", color: period === days ? "#FFFFFF" : WK.muted }}
            >
              近{days}天
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {periodMetrics.map((metric) => (
          <div key={metric.label} className="rounded-2xl p-3" style={{ background: WK.paper, border: `1px solid ${WK.line}` }}>
            <div className="text-[9px]" style={{ color: WK.muted }}>{metric.label}</div>
            <div className="mt-1 truncate text-[17px] font-bold leading-none" style={{ color: WK.ink }}>{metric.value}</div>
            <div className="mt-1.5 flex items-center gap-0.5 text-[8px]" style={{ color: metric.delta.positive ? WK.success : WK.danger }}>
              {metric.delta.positive ? <TrendingUp size={9} /> : <TrendingDown size={9} />}
              {metric.delta.text}
            </div>
          </div>
        ))}
      </div>

      <section className="rounded-2xl p-3.5" style={{ background: WK.paper, border: `1px solid ${WK.line}` }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[12px] font-bold" style={{ color: WK.ink }}>近7日成交</div>
            <div className="mt-0.5 text-[9px]" style={{ color: WK.subtle }}>按付款日期统计</div>
          </div>
          <div className="text-right">
            <div className="text-[15px] font-bold" style={{ color: WK.primary }}>{money(trendTotal)}</div>
            <div className="text-[8px]" style={{ color: WK.subtle }}>7日合计</div>
          </div>
        </div>
        <div className="mt-4 flex h-24 items-end gap-1.5">
          {trendDays.map((day) => (
            <div key={day.key} className="flex min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[8px] font-semibold" style={{ color: day.amount ? WK.text : WK.subtle }}>
                {day.amount ? Math.round(day.amount) : ""}
              </span>
              <div className="flex h-[68px] w-full items-end justify-center">
                <div
                  className="w-full max-w-7 rounded-t-[5px]"
                  style={{
                    height: day.amount ? `${Math.max(8, (day.amount / trendMax) * 100)}%` : "3px",
                    background: day.key === today ? WK.primary : day.amount ? "#E8A9C0" : WK.line,
                  }}
                />
              </div>
              <span className="text-[8px]" style={{ color: day.key === today ? WK.primary : WK.subtle }}>{day.label}</span>
            </div>
          ))}
        </div>
      </section>

      <WangkaStoreAccountCard onChanged={refresh} />

      <section className="rounded-2xl p-3.5" style={{ background: WK.paper, border: `1px solid ${WK.line}` }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: WK.ink }}>
            <PieChart size={14} style={{ color: WK.primary }} />订单状态分布
          </div>
          <span className="text-[9px]" style={{ color: WK.subtle }}>全部 {allOrders.length} 笔</span>
        </div>
        <div className="mt-3 space-y-2">
          {statusStats.map((item) => (
            <div key={item.key}>
              <div className="flex items-center justify-between gap-2 text-[9px]">
                <span className="flex min-w-0 items-center gap-1.5">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: item.color }} />
                  <span style={{ color: WK.text }}>{item.label}</span>
                </span>
                <span className="shrink-0" style={{ color: WK.muted }}>
                  {item.count} 笔 · {money(item.amount)}
                </span>
              </div>
              <div className="mt-1 h-1 overflow-hidden rounded-full" style={{ background: WK.canvas }}>
                <div className="h-full rounded-full" style={{ width: `${(item.count / statusMax) * 100}%`, background: item.color, minWidth: item.count ? 4 : 0 }} />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-2xl p-3.5" style={{ background: WK.paper, border: `1px solid ${WK.line}` }}>
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: WK.ink }}>
            <CircleDollarSign size={14} style={{ color: WK.primary }} />商品销售排行
          </div>
          <span className="text-[9px]" style={{ color: WK.subtle }}>近{period}天</span>
        </div>
        {topProducts.length ? (
          <div className="mt-3 divide-y" style={{ borderColor: WK.line }}>
            {topProducts.map((product, index) => (
              <div key={product.key} className="flex items-center gap-2.5 py-2 first:pt-0 last:pb-0">
                <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-[12px]" style={{ background: "linear-gradient(135deg, #FBEAF1 0%, #FFF1E8 100%)" }}>
                  {product.image ? (
                    <img src={product.image} alt={product.name} className="h-full w-full scale-[1.35] object-cover object-center" loading="lazy" />
                  ) : (
                    <div className="grid h-full w-full place-items-center" style={{ background: WK.primarySoft, color: WK.primary }}>
                      <PackageCheck size={18} />
                    </div>
                  )}
                  <span className="absolute left-0 top-0 grid h-[18px] w-[18px] place-items-center rounded-br-[10px] bg-black/55 text-[8px] font-bold text-white">{index + 1}</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[10px] font-semibold" style={{ color: WK.text }}>{product.name}</span>
                    <span className="shrink-0 text-[11px] font-bold" style={{ color: WK.primary }}>{money(product.revenue)}</span>
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <span className="w-8 shrink-0 text-[8px]" style={{ color: WK.subtle }}>{product.qty} 件</span>
                    <div className="h-1 flex-1 overflow-hidden rounded-full" style={{ background: WK.canvas }}>
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(4, (product.revenue / topProductMax) * 100)}%`, background: index === 0 ? WK.primary : "#E8A9C0" }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="mt-3 rounded-xl px-3 py-5 text-center text-[10px]" style={{ background: WK.canvas, color: WK.subtle }}>本期还没有成交商品</div>
        )}
      </section>

      <section className="rounded-2xl p-3.5" style={{ background: WK.paper, border: `1px solid ${WK.line}` }}>
        <div className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: WK.ink }}>
          <UsersRound size={14} style={{ color: WK.primary }} />客户分析
        </div>
        <div className="mt-3 grid grid-cols-4 gap-1.5">
          {[
            { label: "付款客户", value: `${periodCustomers}` },
            { label: "新客", value: `${newCustomers}` },
            { label: "复购客户", value: `${repeatCustomers}` },
            { label: "复购率", value: `${repeatRate}%` },
          ].map((item) => (
            <div key={item.label} className="rounded-xl px-1 py-2 text-center" style={{ background: WK.canvas }}>
              <div className="text-[16px] font-bold leading-none" style={{ color: WK.ink }}>{item.value}</div>
              <div className="mt-1 text-[8px]" style={{ color: WK.muted }}>{item.label}</div>
            </div>
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between rounded-xl px-3 py-2 text-[9px]" style={{ background: WK.primarySoft, color: WK.text }}>
          <span>人均下单</span>
          <span className="font-bold" style={{ color: WK.primary }}>{ordersPerCustomer.toFixed(1)} 笔 / 人</span>
        </div>
      </section>

      <section>
        <div className="mb-2 flex items-end justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-[13px] font-bold" style={{ color: WK.ink }}>
              <ReceiptText size={15} style={{ color: WK.primary }} />账目明细
            </div>
            <div className="mt-0.5 text-[9px]" style={{ color: WK.subtle }}>订单收款与店铺账户流水</div>
          </div>
          <div className="text-right">
            <div className="text-[13px] font-bold" style={{ color: WK.primary }}>{money(periodRevenue)}</div>
            <div className="text-[8px]" style={{ color: WK.subtle }}>近{period}天成交</div>
          </div>
        </div>
        <div className="mb-2.5 flex items-center gap-1 rounded-xl p-1" style={{ background: WK.paper, border: `1px solid ${WK.line}` }}>
          {([
            { key: "all", label: `全部 ${orderLedgerRows.length + accountLedgerRows.length}` },
            { key: "order", label: `订单 ${orderLedgerRows.length}` },
            { key: "account", label: `账户 ${accountLedgerRows.length}` },
          ] as Array<{ key: FinanceLedgerKind; label: string }>).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setLedgerKind(item.key)}
              className="flex-1 rounded-lg py-1.5 text-[9px] font-semibold"
              style={{ background: ledgerKind === item.key ? WK.primarySoft : "transparent", color: ledgerKind === item.key ? WK.primary : WK.muted }}
            >
              {item.label}
            </button>
          ))}
        </div>
        {ordersQuery.isLoading ? <Loading /> : ledgerRows.length === 0 ? (
          <div className="rounded-2xl px-4 py-8 text-center text-[10px]" style={{ background: WK.paper, color: WK.subtle }}>本期还没有账目记录</div>
        ) : (
          <div className="space-y-2.5">
            {Array.from(ledgerGroups.entries()).sort(([a], [b]) => b.localeCompare(a)).map(([dateKey, rows]) => (
              <div key={dateKey}>
                <div className="mb-1.5 flex items-center justify-between px-1 text-[9px]" style={{ color: WK.muted }}>
                  <span>{financeDayLabel(dateKey)}</span>
                  <span>{rows.length} 笔</span>
                </div>
                <div className="overflow-hidden rounded-2xl" style={{ background: WK.paper, border: `1px solid ${WK.line}` }}>
                  {rows.map((row, index) => (
                    <button
                      key={row.key}
                      type="button"
                      disabled={row.kind !== "order"}
                      onClick={() => row.orderId && setSelectedOrderId(row.orderId)}
                      className="flex w-full items-center gap-2.5 px-3 py-2.5 text-left disabled:cursor-default"
                      style={{ borderTop: index ? `1px solid ${WK.line}` : "none" }}
                    >
                      {row.image ? (
                        <img src={row.image} alt={row.title} className="h-8 w-8 shrink-0 rounded-full object-cover" loading="lazy" />
                      ) : (
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: WK.primarySoft, color: WK.primary }}>
                          <ReceiptText size={14} />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[10px] font-semibold" style={{ color: WK.text }}>{row.title}</span>
                        <span className="mt-0.5 block truncate text-[8px]" style={{ color: WK.subtle }}>{row.subtitle}</span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span
                          className="block text-[11px] font-bold"
                          style={{ color: row.tone === "income" ? WK.primary : row.tone === "expense" ? WK.success : WK.subtle }}
                        >
                          {row.amountText}
                        </span>
                        <span className="mt-0.5 block text-[8px]" style={{ color: WK.subtle }}>{row.time}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
        {allLedgerRows.length > ledgerRows.length ? (
          <div className="mt-2 text-center text-[8px]" style={{ color: WK.subtle }}>仅展示最近 40 笔</div>
        ) : null}
      </section>

      {selectedOrderId ? (
        <OrderDetailSheet
          id={selectedOrderId}
          onClose={() => setSelectedOrderId(null)}
          onChanged={() => {
            void utils.wangka.admin.orders.invalidate();
            void utils.wangka.admin.summary.invalidate();
            void utils.commerce.storeAccount.invalidate();
          }}
        />
      ) : null}
    </div>
  );
}

type InventoryScanLine = {
  key: string;
  productKey: string;
  skuId: string;
  title: string;
  skuName: string;
  image: string;
  stockQty: number;
  qty: number;
};

function InventoryTab() {
  const utils = trpc.useUtils();
  const [view, setView] = useState<"scan" | "movements" | "codes">("scan");
  const [direction, setDirection] = useState<"in" | "out">("in");
  // 不在进入页面时自动申请相机：iOS 没有用户手势时可能只拿到一条黑画面，
  // 看起来像“录像界面”。改为点击“打开手机相机入库/出库”后再启动。
  const [scanning, setScanning] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const [lines, setLines] = useState<InventoryScanLine[]>([]);
  const [note, setNote] = useState("");
  const [manualCode, setManualCode] = useState("");
  const [manualQty, setManualQty] = useState("1");
  const [looking, setLooking] = useState(false);
  const queueRef = useRef<string[]>([]);
  const processingRef = useRef(false);
  const movements = trpc.wangka.admin.movements.useQuery(undefined, { retry: 1 });
  const barcodes = trpc.wangka.admin.barcodes.useQuery(undefined, { retry: 1 });
  const summary = trpc.wangka.admin.summary.useQuery(undefined, { retry: 1 });

  const scanAdjustBatch = trpc.wangka.admin.scanAdjustBatch.useMutation({
    onSuccess: (result: any, variables) => {
      toast.success(`${variables.direction === "in" ? "入库" : "出库"}成功，共 ${result.totalQty} 件`);
      setLines([]);
      setNote("");
      utils.wangka.admin.movements.invalidate();
      utils.wangka.admin.products.invalidate();
      utils.wangka.admin.summary.invalidate();
    },
    onError: (error) => toast.error(error.message || "库存调整失败"),
  });

  const addResolved = (result: any, addQty: number) => {
    const qty = Math.max(1, Math.min(9999, Math.floor(addQty) || 1));
    const key = `${result.productKey}:${result.skuId}`;
    setLines((current) => {
      const index = current.findIndex((line) => line.key === key);
      if (index >= 0) {
        const next = [...current];
        next[index] = {
          ...next[index],
          qty: Math.min(9999, next[index].qty + qty),
          stockQty: Number(result.stockQty) || 0,
        };
        return next;
      }
      return [
        ...current,
        {
          key,
          productKey: String(result.productKey || ""),
          skuId: String(result.skuId || ""),
          title: String(result.title || ""),
          skuName: String(result.skuName || ""),
          image: String(result.image || ""),
          stockQty: Number(result.stockQty) || 0,
          qty,
        },
      ];
    });
  };

  const drainQueue = async () => {
    if (processingRef.current) return;
    processingRef.current = true;
    try {
      while (queueRef.current.length) {
        const code = queueRef.current.shift()!;
        try {
          const result = await utils.wangka.scan.resolve.fetch({ code });
          addResolved(result, 1);
        } catch (error: any) {
          toast.error(error?.message || "没有找到这个商品码");
        }
      }
    } finally {
      processingRef.current = false;
    }
  };

  const enqueueScan = (raw: string) => {
    const code = String(raw || "").trim();
    if (!code) return;
    queueRef.current.push(code);
    void drainQueue();
  };

  const lookupManual = async () => {
    const code = manualCode.trim();
    if (!code) return toast.error("请输入商品条形码");
    const qtyValue = Number(manualQty);
    if (!Number.isInteger(qtyValue) || qtyValue < 1 || qtyValue > 9999) return toast.error("请输入正确的数量");
    setLooking(true);
    try {
      const result = await utils.wangka.scan.resolve.fetch({ code });
      addResolved(result, qtyValue);
      setManualCode("");
      setManualQty("1");
    } catch (error: any) {
      toast.error(error?.message || "没有找到这个商品码");
    } finally {
      setLooking(false);
    }
  };

  const changeDirection = (next: "in" | "out") => {
    if (next === direction) return;
    if (lines.length && !window.confirm("切换入库/出库会清空本次扫码清单，继续？")) return;
    setDirection(next);
    setLines([]);
    setNote("");
    setScanning(true);
  };

  const updateLineQty = (key: string, value: number) => {
    const qty = Math.max(1, Math.min(9999, Math.floor(value) || 1));
    setLines((current) => current.map((line) => (line.key === key ? { ...line, qty } : line)));
  };

  const stepLineQty = (key: string, delta: number) => {
    setLines((current) =>
      current.map((line) => (line.key === key ? { ...line, qty: Math.max(1, Math.min(9999, line.qty + delta)) } : line))
    );
  };

  const removeLine = (key: string) => setLines((current) => current.filter((line) => line.key !== key));

  const totalQty = lines.reduce((sum, line) => sum + line.qty, 0);
  const manualQtyValue = Math.max(1, Math.min(9999, Math.floor(Number(manualQty)) || 1));

  const confirmAdjust = () => {
    if (!lines.length) return toast.error("请先扫描或添加商品");
    if (direction === "out") {
      const over = lines.find((line) => line.qty > line.stockQty);
      if (over) return toast.error(`${over.title} 出库数量不能超过当前库存`);
    }
    scanAdjustBatch.mutate({
      direction,
      items: lines.map((line) => ({ productKey: line.productKey, skuId: line.skuId, qty: line.qty })),
      note: note.trim(),
    });
  };

  return (
    <div className="space-y-3">
      <StatStrip columns={2} loading={summary.isLoading} items={[
        { label: "共享库存（件）", value: summary.data?.stock ?? 0, color: WK.primary },
        { label: "已绑定商品码", value: (barcodes.data || []).length, color: WK.ink },
      ]} />
      <div className="grid grid-cols-3 gap-1.5">
        {[
          { key: "scan" as const, label: "扫码出入库" },
          { key: "movements" as const, label: "库存流水" },
          { key: "codes" as const, label: "商品码" },
        ].map((item) => {
          const active = view === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setView(item.key);
                setScanning(item.key === "scan");
              }}
              className="rounded-xl py-2 text-[10px] font-semibold"
              style={{ background: active ? WK.primarySoft : WK.paper, color: active ? WK.primaryDark : WK.muted, border: `1px solid ${active ? WK.primary : WK.line}` }}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {view === "scan" ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => changeDirection("in")}
              className="flex h-9 items-center justify-center gap-1.5 rounded-xl text-[11px] font-bold"
              style={{
                background: direction === "in" ? WK.success : WK.paper,
                color: direction === "in" ? "#FFFFFF" : WK.muted,
                border: `1px solid ${direction === "in" ? WK.success : WK.line}`,
              }}
            >
              <ArrowDownToLine size={14} /> 入库
            </button>
            <button
              type="button"
              onClick={() => changeDirection("out")}
              className="flex h-9 items-center justify-center gap-1.5 rounded-xl text-[11px] font-bold"
              style={{
                background: direction === "out" ? WK.danger : WK.paper,
                color: direction === "out" ? "#FFFFFF" : WK.muted,
                border: `1px solid ${direction === "out" ? WK.danger : WK.line}`,
              }}
            >
              <ArrowUpFromLine size={14} /> 出库
            </button>
          </div>

          <WangkaScanner
            active={scanning}
            onStart={() => setScanning(true)}
            onStop={() => setScanning(false)}
            onDetected={enqueueScan}
            startLabel={direction === "in" ? "打开手机相机入库" : "打开手机相机出库"}
            brandLogo={WK_BRAND_LOGO}
            brandTitle="旺卡扫描"
            brandSubtitle={direction === "in" ? (scanning ? "旺卡宠物扫描中" : "旺卡宠物扫描已暂停") : (scanning ? "旺卡宠物出库中" : "旺卡宠物出库已暂停")}
          />

          <div className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2" style={{ background: WK.paper }}>
            <div className="flex items-center gap-1">
              <span className="mr-0.5 text-[10px] font-semibold" style={{ color: WK.muted }}>每扫一次</span>
              <button type="button" onClick={() => setManualQty(String(Math.max(1, manualQtyValue - 1)))} className="grid h-7 w-7 place-items-center rounded-md bg-white" style={{ color: WK.text, boxShadow: `inset 0 0 0 1px ${WK.line}` }} aria-label="减少数量"><Minus size={12} /></button>
              <input type="number" inputMode="numeric" min={1} max={9999} value={manualQty} onChange={(event) => setManualQty(event.target.value)} onFocus={(event) => event.currentTarget.select()} onBlur={() => setManualQty(String(manualQtyValue))} className="h-7 w-10 rounded-md border bg-white text-center text-[12px] font-bold outline-none" style={{ borderColor: WK.line, color: WK.ink }} aria-label="入库数量" />
              <button type="button" onClick={() => setManualQty(String(Math.min(9999, manualQtyValue + 1)))} className="grid h-7 w-7 place-items-center rounded-md bg-white" style={{ color: WK.text, boxShadow: `inset 0 0 0 1px ${WK.line}` }} aria-label="增加数量"><Plus size={12} /></button>
              <span className="ml-0.5 text-[10px]" style={{ color: WK.muted }}>件</span>
            </div>
            <button type="button" onClick={() => setManualOpen((value) => !value)} className="inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[10px] font-semibold" style={{ background: manualOpen ? WK.primarySoft : WK.canvas, color: WK.primary }} aria-expanded={manualOpen}>
              <Barcode size={12} />手动输入
            </button>
          </div>

          {manualOpen ? (
            <div className="rounded-xl p-2.5" style={{ background: WK.paper }}>
              <div className="flex gap-2">
                <input
                  style={{ ...inputStyle, flex: 1, height: 38 }}
                  value={manualCode}
                  onChange={(event) => setManualCode(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void lookupManual();
                  }}
                  placeholder="输入商品条码，按回车加入"
                  aria-label="商品条形码"
                />
                <button type="button" disabled={looking} onClick={() => void lookupManual()} className="inline-flex h-[38px] min-w-[62px] items-center justify-center gap-1 rounded-full px-3 text-[11px] font-semibold text-white disabled:opacity-50" style={{ background: WK.primary }}>
                  {looking ? <RefreshCw size={13} className="animate-spin" /> : null}加入
                </button>
              </div>
              <p className="mt-1.5 text-[9px]" style={{ color: WK.subtle }}>输入后按回车，或点加入；同一商品会自动累加。</p>
            </div>
          ) : null}

          {lines.length ? (
            <section className="rounded-[22px] p-3" style={{ background: WK.paper }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-[12px] font-bold" style={{ color: WK.ink }}>本次{direction === "in" ? "入库" : "出库"}清单</span>
                  <span className="rounded-full px-2 py-0.5 text-[9px]" style={{ background: direction === "in" ? WK.successSoft : WK.dangerSoft, color: direction === "in" ? WK.success : WK.danger }}>{lines.length} 个商品</span>
                </div>
                <button type="button" onClick={() => setLines([])} className="text-[10px]" style={{ color: WK.subtle }}>清空</button>
              </div>
              <div className="mt-2 space-y-2">
                {lines.map((line) => (
                  <div key={line.key} className="rounded-2xl p-2.5" style={{ background: WK.canvas }}>
                    <div className="flex items-start gap-2">
                      <img src={line.image} alt={line.title} className="h-12 w-12 shrink-0 rounded-xl object-cover" />
                      <div className="min-w-0 flex-1">
                        <div className="line-clamp-2 text-[11px] font-bold leading-4" style={{ color: WK.ink }}>{line.title}</div>
                        <div className="mt-0.5 truncate text-[9px]" style={{ color: WK.muted }}>{line.skuName} · 当前库存 {line.stockQty} 件</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeLine(line.key)}
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-full"
                        style={{ background: WK.paper, color: WK.subtle }}
                        aria-label={`移除 ${line.title}`}
                      >
                        <X size={13} />
                      </button>
                    </div>
                    <div className="mt-2 flex items-center justify-between">
                      <span className="text-[10px]" style={{ color: WK.muted }}>本次数量</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => stepLineQty(line.key, -1)}
                          className="grid h-11 w-10 place-items-center rounded-xl border"
                          style={{ borderColor: WK.line, background: WK.paper, color: WK.text }}
                          aria-label="减少数量"
                        >
                          <Minus size={14} />
                        </button>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={9999}
                          value={line.qty}
                          onChange={(event) => updateLineQty(line.key, Number(event.target.value))}
                          onFocus={(event) => event.currentTarget.select()}
                          className="h-11 w-16 rounded-xl border bg-white text-center text-[17px] font-bold outline-none"
                          style={{ borderColor: WK.line, color: WK.ink }}
                          aria-label={`${line.title} 数量`}
                        />
                        <button
                          type="button"
                          onClick={() => stepLineQty(line.key, 1)}
                          className="grid h-11 w-10 place-items-center rounded-xl border"
                          style={{ borderColor: WK.line, background: WK.paper, color: WK.text }}
                          aria-label="增加数量"
                        >
                          <Plus size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3">
                <Field label="备注（可选）">
                  <input style={inputStyle} value={note} onChange={(event) => setNote(event.target.value)} placeholder="例如：新到货 12 箱" maxLength={200} />
                </Field>
              </div>
              <div className="mt-3 flex items-end justify-between gap-3">
                <div>
                  <div className="text-[9px]" style={{ color: WK.subtle }}>合计</div>
                  <div className="text-[22px] font-bold leading-none" style={{ color: direction === "in" ? WK.success : WK.danger }}>
                    {totalQty}<span className="ml-1 text-[10px] font-normal" style={{ color: WK.muted }}>件</span>
                  </div>
                </div>
                <Button className="min-w-[150px] flex-1" loading={scanAdjustBatch.isPending} onClick={confirmAdjust}>
                  {direction === "in" ? "确认入库" : "确认出库"} {totalQty} 件
                </Button>
              </div>
            </section>
          ) : (
            <div className="rounded-[20px] px-4 py-5 text-center" style={{ background: WK.paper }}>
              <div className="mx-auto grid h-11 w-11 place-items-center rounded-2xl" style={{ background: WK.successSoft, color: WK.success }}>
                <ScanLine size={20} />
              </div>
              <div className="mt-2 text-[12px] font-bold" style={{ color: WK.ink }}>等待扫描商品</div>
              <p className="mt-1 text-[10px] leading-5" style={{ color: WK.muted }}>把商品条码对准上方摄像头，识别后会自动加入清单；每扫一次按上方数量累加。</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => { setScanning(false); setView("movements"); }} className="flex items-center justify-between rounded-2xl px-3 py-2.5 text-left" style={{ background: WK.paper }}>
              <span className="text-[11px] font-semibold" style={{ color: WK.text }}>库存流水</span>
              <span className="text-[10px]" style={{ color: WK.muted }}>{(movements.data || []).length} 条</span>
            </button>
            <button type="button" onClick={() => { setScanning(false); setView("codes"); }} className="flex items-center justify-between rounded-2xl px-3 py-2.5 text-left" style={{ background: WK.paper }}>
              <span className="text-[11px] font-semibold" style={{ color: WK.text }}>商品码</span>
              <span className="text-[10px]" style={{ color: WK.muted }}>{(barcodes.data || []).length} 个</span>
            </button>
          </div>
        </>
      ) : null}
      {view === "codes" ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-0.5">
            <div>
              <div className="text-[13px] font-bold" style={{ color: WK.ink }}>商品条形码</div>
              <p className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>按商品查看绑定情况，点商品进入规格绑定。</p>
            </div>
            <span className="text-[9px]" style={{ color: WK.subtle }}>未绑定优先</span>
          </div>
          <BarcodeProductList embedded origin="inventory" />
        </div>
      ) : null}

      {view === "movements" ? (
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
      ) : null}
    </div>
  );
}

function MembersTab({ canManageRoles }: { canManageRoles: boolean }) {
  const utils = trpc.useUtils();
  const members = trpc.wangka.admin.members.useQuery(undefined, { retry: 1 });
  const summary = trpc.wangka.admin.summary.useQuery(undefined, { retry: 1 });
  const setRole = trpc.wangka.admin.setMemberRole.useMutation({
    onSuccess: () => {
      toast.success("会员身份已更新");
      utils.wangka.admin.members.invalidate();
      utils.wangka.admin.summary.invalidate();
    },
    onError: (error) => toast.error(error.message || "操作失败"),
  });

  return (
    <div className="space-y-3">
      <StatStrip columns={2} loading={summary.isLoading} items={[
        { label: "会员", value: summary.data?.members ?? 0, color: WK.ink },
        { label: "宠物档案", value: summary.data?.pets ?? 0, color: WK.primary },
      ]} />
      <div className="rounded-2xl px-4 py-3 text-[11px] leading-5" style={{ background: WK.primarySoft, color: WK.primaryDark }}>
        {canManageRoles
          ? "版本继承为旺咔的注册用户会自动出现在这里，不需要先进商城。只有系统超级管理员可以设置或取消管理员。"
          : "版本继承为旺咔的注册用户会自动出现在这里，不需要先进商城。管理员设置仅系统超级管理员可操作。"}
      </div>
      {members.isLoading ? <Loading /> : null}
      {(members.data || []).map((member: any) => (
        <div key={member.id} className="rounded-[20px] p-3.5" style={{ background: WK.paper }}>
          <div className="flex items-start gap-3">
            {member.avatar ? (
              <img src={member.avatar} alt={member.name || "会员头像"} loading="lazy" className="h-11 w-11 shrink-0 rounded-full object-cover" />
            ) : (
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full" style={{ background: WK.primarySoft, color: WK.primary }}><Users size={18} /></div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[12px] font-semibold" style={{ color: WK.ink }}>{member.name || `会员 ${member.userId}`}</span>
                {member.isVirtual ? (
                  <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[8px] font-semibold" style={{ background: WK.blueSoft, color: WK.blue }}>
                    版本会员
                  </span>
                ) : null}
                {member.isSuperAdmin || member.isMerchant || member.role === "admin" ? <ShieldCheck size={12} style={{ color: WK.primary }} /> : null}
              </div>
              <div className="mt-0.5 truncate text-[10px]" style={{ color: WK.muted }}>昵称：{member.nickname || member.name || "未设置"}</div>
              <div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>
                {member.phone || "未绑定手机"} · {member.isVirtual ? `${formatDate(member.createdAt)} 注册` : `${formatDate(member.createdAt)} 加入`}
              </div>
            </div>
            {member.isSuperAdmin || member.isMerchant ? (
              <span className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ background: WK.primarySoft, color: WK.primaryDark }}>
                {member.isSuperAdmin ? "超级管理员" : "商家管理员"}
              </span>
            ) : canManageRoles ? (
              <button
                type="button"
                onClick={() => {
                  const next = member.role === "admin" ? "member" : "admin";
                  if (window.confirm(`确定把 ${member.name || "该会员"} 设为${next === "admin" ? "管理员" : "普通会员"}吗？`)) {
                    setRole.mutate({ userId: member.userId, role: next });
                  }
                }}
                disabled={setRole.isPending}
                className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold"
                style={{ background: member.role === "admin" ? WK.successSoft : WK.canvas, color: member.role === "admin" ? WK.success : WK.muted }}
              >
                {member.role === "admin" ? "管理员" : "设为管理员"}
              </button>
            ) : (
              <span className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ background: member.role === "admin" ? WK.successSoft : WK.canvas, color: member.role === "admin" ? WK.success : WK.muted }}>
                {member.role === "admin" ? "管理员" : "普通会员"}
              </span>
            )}
          </div>
          <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl px-2.5 py-2" style={{ background: WK.canvas }}>
            <div className="flex min-w-0 items-center gap-1.5 text-[10px]">
              <ClipboardList size={12} style={{ color: WK.primary }} />
              <span style={{ color: WK.text }}>下过 <b>{member.orderCount || 0}</b> 单</span>
              <span style={{ color: WK.subtle }}>·</span>
              <span style={{ color: WK.muted }}>订单金额</span>
              <b className="truncate" style={{ color: WK.primary }}>{money(member.orderAmount || 0)}</b>
            </div>
            {member.lastOrderAt ? (
              <span className="shrink-0 text-[9px]" style={{ color: WK.subtle }}>最近 {formatDate(member.lastOrderAt)}</span>
            ) : (
              <span className="shrink-0 text-[9px]" style={{ color: WK.subtle }}>暂无订单</span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function SettingsTab({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const utils = trpc.useUtils();
  const settings = trpc.wangka.admin.settings.useQuery(undefined, { retry: 1 });
  const defaultCommission = trpc.commerce.defaultCommission.useQuery(undefined, { retry: 1 });
  const [form, setForm] = useState({ paymentInstruction: "", serviceContact: "" });
  const [defaultPct, setDefaultPct] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [defaultLoaded, setDefaultLoaded] = useState(false);

  useEffect(() => {
    if (loaded || !settings.data) return;
    setForm({ paymentInstruction: settings.data.paymentInstruction, serviceContact: settings.data.serviceContact });
    setLoaded(true);
  }, [loaded, settings.data]);

  useEffect(() => {
    if (defaultLoaded || !defaultCommission.data) return;
    setDefaultPct(String(defaultCommission.data.commissionRateBps / 100));
    setDefaultLoaded(true);
  }, [defaultCommission.data, defaultLoaded]);

  const save = trpc.wangka.admin.saveSettings.useMutation({
    onSuccess: () => {
      toast.success("店铺设置已保存");
      utils.wangka.storeSettings.invalidate();
      utils.wangka.admin.settings.invalidate();
    },
    onError: (error) => toast.error(error.message || "保存失败"),
  });
  const saveDefault = trpc.commerce.setDefaultCommission.useMutation({
    onSuccess: () => {
      toast.success("全局默认分销比例已保存");
      utils.commerce.defaultCommission.invalidate();
      utils.commerce.productCommission.invalidate();
    },
    onError: (error) => toast.error(error.message || "默认分销比例保存失败"),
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
      <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
        <div className="mb-3 flex items-center gap-1.5">
          <ShieldCheck size={15} style={{ color: WK.primary }} />
          <span className="text-[13px] font-bold" style={{ color: WK.ink }}>全局分销默认比例</span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="number"
            min="0"
            max="100"
            step="0.01"
            inputMode="decimal"
            value={defaultPct}
            disabled={!isSuperAdmin || defaultCommission.isLoading}
            onChange={(event) => setDefaultPct(event.target.value)}
            style={{ ...inputStyle, flex: 1 }}
            aria-label="全局默认分销比例"
          />
          <span className="text-[12px] font-semibold" style={{ color: WK.muted }}>%</span>
          <button
            type="button"
            disabled={!isSuperAdmin || saveDefault.isPending || defaultCommission.isLoading}
            onClick={() => {
              const value = Number(defaultPct);
              if (!Number.isFinite(value) || value < 0 || value > 100) {
                toast.error("默认分销比例必须在 0% 到 100% 之间");
                return;
              }
              saveDefault.mutate({ commissionRateBps: Math.round(value * 100) });
            }}
            className="h-10 shrink-0 rounded-xl px-3 text-[10px] font-semibold disabled:opacity-50"
            style={{ background: WK.primarySoft, color: WK.primary }}
          >
            {saveDefault.isPending ? "保存中…" : "保存默认"}
          </button>
        </div>
        <p className="mt-2 text-[10px] leading-5" style={{ color: WK.subtle }}>
          未单独设置的商品使用此比例，已单独设置的商品不受影响。比例是分销商从主档零售价中分走的份额；零售价本身由商品主档统一，代理店不能改价，只能用自己店铺的活动调整实际成交价。
        </p>
        {!isSuperAdmin ? <p className="mt-1 text-[10px]" style={{ color: WK.warning }}>仅平台超级管理员可修改全局默认比例。</p> : null}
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
