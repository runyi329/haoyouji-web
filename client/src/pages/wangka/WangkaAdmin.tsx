import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Barcode,
  Boxes,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Minus,
  PackageCheck,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  ScanLine,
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
import { WangkaScanner } from "./WangkaScanner";
import { getMibanOrderWalletPaymentSummary } from "../../../../shared/miban-wallet-payment";

type TabKey = "orders" | "members" | "inventory" | "products";

const TABS: Array<{ key: TabKey; label: string; desc: string; icon: any }> = [
  { key: "orders", label: "订单管理", desc: "收款确认、发货与订单状态", icon: ClipboardList },
  { key: "members", label: "会员管理", desc: "会员身份、档案与权限", icon: Users },
  { key: "inventory", label: "库存管理", desc: "扫码出入库、库存流水与商品码", icon: Boxes },
  { key: "products", label: "商品管理", desc: "商品资料、编号条码与上下架", icon: PackageCheck },
];

const adminInputClass =
  "w-full min-w-0 max-w-full h-11 rounded-[14px] border border-[#EAD3DC] bg-white px-3 text-[13px] text-[#4A2B38] outline-none placeholder:text-[#B4969E]";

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
        <div className="grid grid-cols-4 gap-1.5">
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
                <span className="mt-1 block text-[10px] font-bold">{item.label}</span>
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
        {tab === "products" ? <ProductsTab isSuperAdmin={Boolean(context.data?.member.isSuperAdmin)} /> : null}
        {tab === "orders" ? <OrdersTab initialOrderId={initialOrderId} /> : null}
        {tab === "inventory" ? <InventoryTab /> : null}
        {tab === "members" ? <MembersTab canManageRoles={Boolean(context.data?.member.isSuperAdmin)} /> : null}
      </main>
      {settingsOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" onClick={() => setSettingsOpen(false)}>
          <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-4 pb-6" onClick={(event) => event.stopPropagation()}>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-[15px] font-bold" style={{ color: WK.ink }}>店铺设置</div>
                <div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>付款说明与客服信息</div>
              </div>
              <button type="button" onClick={() => setSettingsOpen(false)} className="grid h-8 w-8 place-items-center rounded-full" style={{ background: WK.canvas }} aria-label="关闭店铺设置">
                <X size={16} style={{ color: WK.muted }} />
              </button>
            </div>
            <SettingsTab />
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
    agentScope: product?.master?.agentScope || "brand_only",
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
      highlights: form.highlights.split(/[，,、\n]/).map((item) => item.trim()).filter(Boolean).slice(0, 8),
      imageUrl: form.imageUrl,
      detailImages: form.detailImages.split(/\n/).map((item) => item.trim()).filter(Boolean).slice(0, 12),
      description: form.description,
      shippingMode: form.shippingMode,
      agentScope: isSuperAdmin ? form.agentScope : product?.master?.agentScope || "brand_only",
      skus: skus.map((sku) => ({
        skuId: sku.skuId,
        name: sku.name,
        spec: sku.spec,
        priceCny: Number(sku.priceCny),
        stockQty: Number(sku.stockQty),
        maxPurchaseQty: Number(sku.maxPurchaseQty) || 10,
        isActive: sku.isActive,
      })),
    });
  };

  const input = adminInputClass;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" onClick={onClose}>
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-4 pb-8" onClick={(event) => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-[15px] font-bold" style={{ color: WK.ink }}>{isEdit ? "编辑商品" : "新建商品"}</div>
            <div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>
              {isSuperAdmin ? "保存后直接上架" : "提交后等待确认，确认后上架"}
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full" style={{ background: WK.canvas }} aria-label="关闭">
            <X size={16} style={{ color: WK.muted }} />
          </button>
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
                  图片、详情、分类与卖点由更高权限维护；可修改名称、售价、库存和包邮。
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
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>包邮设置</span>
              <select value={form.shippingMode} onChange={(event) => setForm((current) => ({ ...current, shippingMode: event.target.value }))} className={input}>
                <option value="free">包邮</option>
                <option value="collect">不包邮，运费到付</option>
                <option value="inherit">沿用商品原说明</option>
              </select>
            </label>
            {isSuperAdmin ? (
              <label className="block">
                <span className="mb-1 block text-[10px] font-semibold" style={{ color: WK.muted }}>代理范围</span>
                <select value={form.agentScope} onChange={(event) => setForm((current) => ({ ...current, agentScope: event.target.value }))} className={input}>
                  <option value="brand_only">仅旺咔可卖</option>
                  <option value="all_agents">允许所有子品牌代理</option>
                </select>
              </label>
            ) : (
              <div className="rounded-xl px-3 py-2 text-[10px] leading-4" style={{ background: WK.canvas, color: WK.muted }}>代理范围由米伴总店设置</div>
            )}
          </div>
          <div className="rounded-2xl p-3" style={{ background: WK.canvas }}>
            <div className="mb-2 flex items-center justify-between">
              <div className="text-[11px] font-bold" style={{ color: WK.ink }}>规格、售价与库存</div>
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
                    <label className="block"><span className="text-[9px]" style={{ color: WK.subtle }}>库存</span><input type="number" min="0" step="1" value={sku.stockQty} onChange={(event) => updateSku(index, { stockQty: event.target.value })} className={`${input} !h-9 !text-[11px]`} /></label>
                    <label className="block"><span className="text-[9px]" style={{ color: WK.subtle }}>每单限购</span><input type="number" min="1" max="20" step="1" value={sku.maxPurchaseQty} onChange={(event) => updateSku(index, { maxPurchaseQty: event.target.value })} className={`${input} !h-9 !text-[11px]`} /></label>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <Button className="w-full" loading={save.isPending} disabled={upload.isPending} onClick={submit}>{isEdit ? "保存商品资料" : isSuperAdmin ? "保存并上架" : "提交确认"}</Button>
        </div>
      </div>
    </div>
  );
}

function AgentListings({ onClose }: { onClose: () => void }) {
  const [storeId, setStoreId] = useState<number | null>(null);
  const stores = trpc.wangka.admin.agentStores.useQuery(undefined, { retry: 1 });
  const products = trpc.wangka.admin.agentProducts.useQuery({ storeId: storeId || 0 }, { enabled: Boolean(storeId), retry: 1 });
  const setListing = trpc.wangka.admin.setAgentListing.useMutation({
    onSuccess: () => {
      toast.success("代理上架关系已更新");
      products.refetch();
    },
    onError: (error) => toast.error(error.message || "代理上架失败"),
  });
  useEffect(() => {
    if (!storeId && stores.data?.length) setStoreId(stores.data[0].id);
  }, [storeId, stores.data]);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" onClick={onClose}>
      <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-white p-4 pb-8" onClick={(event) => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div><div className="text-[15px] font-bold" style={{ color: WK.ink }}>代理上架</div><div className="mt-0.5 text-[10px]" style={{ color: WK.muted }}>总店允许代理的商品，代理店勾选后同步到自己的店铺</div></div>
          <button type="button" onClick={onClose} className="grid h-8 w-8 place-items-center rounded-full" style={{ background: WK.canvas }} aria-label="关闭"><X size={16} style={{ color: WK.muted }} /></button>
        </div>
        {(stores.data || []).length ? (
          <select value={storeId || ""} onChange={(event) => setStoreId(Number(event.target.value))} className={adminInputClass}>
            {(stores.data || []).map((store: any) => <option key={store.id} value={store.id}>{store.storeName}（{store.storeKey}）</option>)}
          </select>
        ) : null}
        <div className="mt-3 space-y-2">
          {!stores.isLoading && !(stores.data || []).length ? <EmptyState title="还没有可代理的子品牌门店" description="新建其他子品牌门店后，可在这里勾选旺咔商品同步上架。" /> : null}
          {products.isLoading ? <Loading /> : null}
          {Boolean(storeId) && !products.isLoading && !(products.data || []).length ? <EmptyState title="没有可代理商品" description="商品需要先在米伴总店把代理范围设为“允许所有子品牌代理”。" /> : null}
          {(products.data || []).map((product: any) => (
            <div key={product.key} className="flex items-center gap-2 rounded-2xl border p-2.5" style={{ borderColor: WK.line }}>
              <img src={product.image} alt={product.title} className="h-12 w-12 rounded-lg object-cover" />
              <div className="min-w-0 flex-1"><div className="line-clamp-2 text-[11px] font-semibold" style={{ color: WK.text }}>{product.title}</div><div className="mt-0.5 text-[9px]" style={{ color: WK.muted }}>{product.brand} · {product.skus?.length || 0} 个规格</div></div>
              <button type="button" onClick={() => setListing.mutate({ storeId: storeId!, productKey: product.key, active: !product.listed })} disabled={setListing.isPending} className="shrink-0 rounded-full px-3 py-1.5 text-[10px] font-semibold" style={{ background: product.listed ? WK.successSoft : WK.primarySoft, color: product.listed ? WK.success : WK.primary }}>{product.listed ? "已代理" : "勾选代理"}</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function ProductsTab({ isSuperAdmin }: { isSuperAdmin: boolean }) {
  const [, navigate] = useLocation();
  const utils = trpc.useUtils();
  const products = trpc.wangka.admin.products.useQuery(undefined, { retry: 1 });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [qr, setQr] = useState<{ code: string; title: string } | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [editor, setEditor] = useState<{ product?: any } | null>(null);
  const [agentOpen, setAgentOpen] = useState(false);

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
      toast.success(variables.isActive ? "已上架" : "已下架，米伴和代理店同步隐藏");
      utils.wangka.admin.products.invalidate();
    },
    onError: (error) => toast.error(error.message || "操作失败"),
  });
  const review = trpc.wangka.admin.reviewProduct.useMutation({
    onSuccess: () => { toast.success("审核结果已保存"); utils.wangka.admin.products.invalidate(); },
    onError: (error) => toast.error(error.message || "审核失败"),
  });

  const productList = products.data || [];
  const pending = productList.filter((product: any) => product.master?.status === "pending_review");
  const productCount = productList.length;
  const skuCount = productList.reduce((sum: number, product: any) => sum + product.skus.length, 0);

  return (
    <div className="space-y-3">
      <StatStrip columns={2} loading={products.isLoading} items={[
        { label: "商品", value: productCount, color: WK.ink },
        { label: "规格", value: skuCount, color: WK.primary },
      ]} />
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Button className="w-full" onClick={() => setCreateMenuOpen((open) => !open)}><Plus size={14} />新建商品<ChevronDown size={14} /></Button>
          {createMenuOpen ? (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setCreateMenuOpen(false)} />
              <div className="absolute left-0 right-0 top-full z-40 mt-1 overflow-hidden rounded-xl bg-white" style={{ border: `1px solid ${WK.line}`, boxShadow: "0 12px 30px rgba(74,43,56,0.14)" }}>
                <button type="button" onClick={() => { setCreateMenuOpen(false); navigate(wkPath("/admin/barcodes")); }} className="flex w-full items-center gap-2 px-3 py-3 text-left text-[12px] font-semibold" style={{ color: WK.text }}><Barcode size={15} style={{ color: WK.primary }} />绑定条形码</button>
              </div>
            </>
          ) : null}
        </div>
        {isSuperAdmin ? <Button kind="quiet" className="flex-1" onClick={() => setAgentOpen(true)}><ShieldCheck size={14} />代理上架</Button> : null}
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
        return (
          <section key={product.key} className="overflow-hidden rounded-[22px]" style={{ background: WK.paper }}>
            <div className="flex gap-3 p-3.5">
              <img src={product.image} alt={product.title} className="h-16 w-16 rounded-xl object-cover" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-semibold" style={{ color: WK.primary }}>{product.brand} · {product.badge || "商品"}</span>
                  <span className="rounded-full px-1.5 py-0.5 text-[9px] font-semibold" style={{ background: isPending ? WK.warningSoft : product.master?.status === "on_sale" ? WK.successSoft : WK.canvas, color: isPending ? WK.warning : product.master?.status === "on_sale" ? WK.success : WK.muted }}>{statusLabel}</span>
                </div>
                <div className="mt-0.5 line-clamp-2 text-[12px] font-bold leading-5" style={{ color: WK.ink }}>{product.title}</div>
                <div className="mt-1 text-[10px]" style={{ color: WK.muted }}>合计库存 {product.totalStock} 件 · {product.skus.length} 个规格</div>
                <div className="mt-1 flex flex-wrap gap-1 text-[9px]" style={{ color: WK.subtle }}>
                  <span>{product.master?.shippingText || "运费按商品说明"}</span>
                  <span>·</span>
                  <span>{product.master?.agentScope === "all_agents" ? "允许代理" : "仅本品牌"}</span>
                </div>
              </div>
              <button type="button" onClick={() => setEditor({ product })} className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: WK.primarySoft, color: WK.primary }} aria-label="编辑商品资料"><Pencil size={13} /></button>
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
                      <button type="button" onClick={() => toggle.mutate({ productKey: product.key, skuId: sku.id, isActive: !sku.isActive })} className="shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold" style={{ background: sku.isActive ? WK.successSoft : WK.dangerSoft, color: sku.isActive ? WK.success : WK.danger }}>{sku.isActive ? "已上架" : "已下架"}</button>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <div className="flex h-10 flex-1 items-center rounded-xl border px-2" style={{ borderColor: WK.line }}>
                        <span className="text-[10px]" style={{ color: WK.subtle }}>库存</span>
                        <input type="number" inputMode="numeric" min={0} value={draft} onChange={(event) => setDrafts((current) => ({ ...current, [draftKey]: event.target.value }))} className="min-w-0 flex-1 bg-transparent px-2 text-right text-[14px] font-bold outline-none" style={{ color: WK.ink }} />
                        <span className="text-[10px]" style={{ color: WK.subtle }}>件</span>
                      </div>
                      <Button kind={dirty ? "primary" : "quiet"} disabled={!dirty} loading={setStock.isPending && setStock.variables?.skuId === sku.id} onClick={() => {
                        const value = Number(draft);
                        if (!Number.isInteger(value) || value < 0) return toast.error("请输入正确的库存数量");
                        setStock.mutate({ productKey: product.key, skuId: sku.id, stockQty: value, note: "旺咔后台手动设置库存" });
                      }} className="!h-10 shrink-0 !px-3 !text-[11px]">保存</Button>
                      <button type="button" onClick={() => setQr({ code: `WANGKA|${product.key}|${sku.id}`, title: `${product.title} · ${sku.name}` })} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: WK.primarySoft, color: WK.primary }} aria-label="查看商品二维码"><QrCode size={17} /></button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      {editor ? <ProductEditor product={editor.product} isSuperAdmin={isSuperAdmin} onClose={() => setEditor(null)} onSaved={() => utils.wangka.admin.products.invalidate()} /> : null}
      {agentOpen ? <AgentListings onClose={() => setAgentOpen(false)} /> : null}
      {qr ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/45 p-6" onClick={() => setQr(null)}>
          <div className="w-full max-w-xs rounded-[26px] bg-white p-5 text-center" onClick={(event) => event.stopPropagation()}>
            <div className="mx-auto w-fit rounded-2xl border p-3" style={{ borderColor: WK.line }}><QRCodeSVG value={qr.code} size={190} fgColor={WK.ink} /></div>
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
      <StatStrip loading={summary.isLoading} items={[
        { label: "待确认收款", value: summary.data?.proofSubmitted ?? 0, color: WK.blue },
        { label: "待发货", value: summary.data?.paid ?? 0, color: WK.primary },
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
  const [scanning, setScanning] = useState(false);
  const [lines, setLines] = useState<InventoryScanLine[]>([]);
  const [note, setNote] = useState("");
  const [manualCode, setManualCode] = useState("");
  const [manualQty, setManualQty] = useState("1");
  const [looking, setLooking] = useState(false);
  const queueRef = useRef<string[]>([]);
  const processingRef = useRef(false);
  const movements = trpc.wangka.admin.movements.useQuery(undefined, { retry: 1 });
  const barcodes = trpc.wangka.admin.barcodes.useQuery(undefined, { retry: 1 });
  const products = trpc.wangka.admin.products.useQuery(undefined, { retry: 1 });
  const summary = trpc.wangka.admin.summary.useQuery(undefined, { retry: 1 });
  const [binding, setBinding] = useState({ productKey: "", skuId: "", code: "", note: "" });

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
    setScanning(false);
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

  const selectedProduct = (products.data || []).find((product: any) => product.key === binding.productKey);
  const productOptions = products.data || [];

  return (
    <div className="space-y-3">
      <StatStrip columns={2} loading={summary.isLoading} items={[
        { label: "共享库存（件）", value: summary.data?.stock ?? 0, color: WK.primary },
        { label: "已绑定商品码", value: (barcodes.data || []).length, color: WK.ink },
      ]} />
      <div className="flex items-start gap-2 rounded-2xl px-3 py-2.5 text-[10px] leading-5" style={{ background: WK.successSoft, color: "#2F776B" }}>
        <CheckCircle2 size={13} className="mt-0.5 shrink-0" />
        <span>订单确认收款或余额支付时会自动扣减共享库存；这里的扫码出库用于盘点、损耗等手动调整。</span>
      </div>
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
                if (item.key !== "scan") setScanning(false);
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
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl text-[12px] font-bold"
              style={{
                background: direction === "in" ? WK.success : WK.paper,
                color: direction === "in" ? "#FFFFFF" : WK.muted,
                border: `1px solid ${direction === "in" ? WK.success : WK.line}`,
              }}
            >
              <ArrowDownToLine size={15} /> 入库
            </button>
            <button
              type="button"
              onClick={() => changeDirection("out")}
              className="flex h-10 items-center justify-center gap-1.5 rounded-xl text-[12px] font-bold"
              style={{
                background: direction === "out" ? WK.danger : WK.paper,
                color: direction === "out" ? "#FFFFFF" : WK.muted,
                border: `1px solid ${direction === "out" ? WK.danger : WK.line}`,
              }}
            >
              <ArrowUpFromLine size={15} /> 出库
            </button>
          </div>

          <WangkaScanner
            active={scanning}
            onStart={() => setScanning(true)}
            onStop={() => setScanning(false)}
            onDetected={enqueueScan}
            startLabel={direction === "in" ? "开始扫码入库" : "开始扫码出库"}
            hint={direction === "in" ? "扫描已绑定的商品条码，每扫一次自动加 1 件" : "扫描商品条码，每扫一次自动减 1 件"}
          />

          <div className="rounded-[20px] p-3" style={{ background: WK.paper }}>
            <Field label="手动输入商品条形码">
              <div className="flex gap-2">
                <input
                  style={{ ...inputStyle, flex: 1 }}
                  value={manualCode}
                  onChange={(event) => setManualCode(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void lookupManual();
                  }}
                  placeholder="输入或粘贴条形码"
                />
                <Button className="shrink-0" loading={looking} onClick={() => void lookupManual()}>加入</Button>
              </div>
            </Field>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[10px]" style={{ color: WK.muted }}>数量</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setManualQty(String(Math.max(1, manualQtyValue - 1)))}
                  className="grid h-11 w-10 place-items-center rounded-xl border"
                  style={{ borderColor: WK.line, background: WK.paper, color: WK.text }}
                  aria-label="减少手动输入数量"
                >
                  <Minus size={14} />
                </button>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={9999}
                  value={manualQty}
                  onChange={(event) => setManualQty(event.target.value)}
                  onFocus={(event) => event.currentTarget.select()}
                  onBlur={() => setManualQty(String(manualQtyValue))}
                  className="h-11 w-[72px] rounded-xl border bg-white text-center text-[17px] font-bold outline-none"
                  style={{ borderColor: WK.line, color: WK.ink }}
                  aria-label="手动输入数量"
                />
                <button
                  type="button"
                  onClick={() => setManualQty(String(Math.min(9999, manualQtyValue + 1)))}
                  className="grid h-11 w-10 place-items-center rounded-xl border"
                  style={{ borderColor: WK.line, background: WK.paper, color: WK.text }}
                  aria-label="增加手动输入数量"
                >
                  <Plus size={14} />
                </button>
              </div>
              <span className="text-[9px]" style={{ color: WK.subtle }}>可手动输入</span>
            </div>
          </div>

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
              <p className="mt-1 text-[10px] leading-5" style={{ color: WK.muted }}>扫描后商品会自动出现；同一商品每扫一次，数量加 1。</p>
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
      <section className="rounded-[22px] p-4" style={{ background: WK.paper }}>
        <div className="mb-2 flex items-center gap-1.5">
          <Barcode size={15} style={{ color: WK.primary }} />
          <span className="text-[13px] font-bold" style={{ color: WK.ink }}>已绑定的商品码</span>
        </div>
        <p className="mb-2 text-[10px] leading-4" style={{ color: WK.muted }}>扫码默认按商品条码识别。新商品可在这里把条形码内容绑定到某个规格。</p>
        <div className="space-y-2">
          {(barcodes.data || []).map((barcode: any) => (
            <div key={barcode.id} className="flex items-center gap-2 rounded-xl border p-2" style={{ borderColor: WK.line }}>
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg" style={{ background: WK.canvas }}>
                <Barcode size={16} style={{ color: WK.ink }} />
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
            <input style={inputStyle} value={binding.code} onChange={(event) => setBinding({ ...binding, code: event.target.value })} placeholder="条形码内容，例如 WANGKA|..." />
            <input style={inputStyle} value={binding.note} onChange={(event) => setBinding({ ...binding, note: event.target.value })} placeholder="备注（可选）" />
            <Button
              className="w-full"
              loading={saveBarcode.isPending}
              onClick={() => {
                if (!binding.productKey || !binding.skuId) return toast.error("请选择商品和规格");
                if (binding.code.trim().length < 3) return toast.error("请填写条形码内容");
                saveBarcode.mutate({ productKey: binding.productKey, skuId: binding.skuId, code: binding.code.trim(), note: binding.note.trim() });
              }}
            >
              <Plus size={14} /> 绑定商品码
            </Button>
          </div>
        </div>
      </section>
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
        <div key={member.id} className="flex items-center gap-3 rounded-[20px] p-3.5" style={{ background: WK.paper }}>
          {member.avatar ? (
            <img src={member.avatar} alt={member.name} className="h-10 w-10 rounded-full object-cover" />
          ) : (
            <div className="grid h-10 w-10 place-items-center rounded-full" style={{ background: WK.primarySoft, color: WK.primary }}><Users size={17} /></div>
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
