/**
 * 奢贝美容院 - 门店管理
 * 路径: /beauty/admin
 * 商品：统一商品主档上架、改价、库存、下架（与米伴、旺咖同一套商品库）。
 * 订单：发货、撤销（原币退回钱包）、确认完成、删除（仅已撤销订单）。
 * 用户申请撤销的订单在这里审核：同意即原币退款并回补库存，拒绝则恢复待发货。
 */
import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc";
import { useLocation } from "wouter";
import { ImagePlus, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { BEAUTY_UI, BeautyPrimaryButton, BeautyShopTopBar, beautyCny, beautySkuLine } from "./beauty-shop-ui";

type SkuForm = { skuId?: string; name: string; spec: string; priceCny: string; stockQty: string; maxPurchaseQty: string; unitLabel: string };
type ProductForm = {
  productKey?: string;
  version?: number;
  title: string;
  subtitle: string;
  category: string;
  badge: string;
  highlights: string;
  imageUrl: string;
  detailImages: string[];
  description: string;
  status: "on_sale" | "off_sale";
  skus: SkuForm[];
};

type AdminProduct = {
  productKey: string;
  name: string;
  subtitle: string;
  category: string;
  imageUrl: string;
  detailImages: string[];
  description: string;
  status: string;
  version: number;
  minPrice: number;
  maxPrice: number;
  stock: number;
  badge: string;
  highlights: string[];
  skus: Array<{ skuId: string; name: string; spec: string; priceCny: number; stockQty: number; maxPurchaseQty: number; unitLabel: string; isActive: boolean }>;
};

type AdminOrder = {
  id: number;
  orderNo: string;
  status: string;
  statusLabel: string;
  totalCny: number;
  receiverName: string;
  receiverPhone: string;
  receiverAddress: string;
  buyerNote: string;
  adminNote: string;
  trackingNo: string;
  trackingCompany: string;
  cancelReason: string;
  refundReason: string;
  refundAdminNote: string;
  createdAt: string;
  items: Array<{ productName: string; skuName: string; imageUrl: string; qty: number; priceCny: number }>;
  walletPayments: Array<{ assetCode: string; amount: string; cnyValue: string; refunded: boolean }>;
};

const emptyForm = (): ProductForm => ({
  title: "",
  subtitle: "",
  category: "美容养护",
  badge: "",
  highlights: "",
  imageUrl: "",
  detailImages: [],
  description: "",
  status: "on_sale",
  skus: [{ name: "默认规格", spec: "", priceCny: "", stockQty: "100", maxPurchaseQty: "20", unitLabel: "件" }],
});

function formFromProduct(product: AdminProduct): ProductForm {
  return {
    productKey: product.productKey,
    version: product.version,
    title: product.name,
    subtitle: product.subtitle,
    category: product.category,
    badge: product.badge,
    highlights: (product.highlights || []).join("\n"),
    imageUrl: product.imageUrl,
    detailImages: product.detailImages || [],
    description: product.description,
    status: product.status === "on_sale" ? "on_sale" : "off_sale",
    skus: product.skus.map((sku) => ({
      skuId: sku.skuId,
      name: sku.name,
      spec: sku.spec,
      priceCny: String(sku.priceCny),
      stockQty: String(sku.stockQty),
      maxPurchaseQty: String(sku.maxPurchaseQty),
      unitLabel: sku.unitLabel || "件",
    })),
  };
}

/** 上传前压缩：最长边 1080，WebP 0.82，单张约 200KB 以内。 */
async function compressForUpload(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("读取图片失败"));
    reader.readAsDataURL(file);
  });
  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("图片解析失败"));
    img.src = dataUrl;
  });
  const maxSide = 1080;
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return dataUrl;
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/webp", 0.82);
}

const field = "h-10 w-full rounded-lg border px-3 text-[13px] outline-none placeholder:text-[#A39B92] focus:border-[#17130F]";
const fieldStyle = { borderColor: BEAUTY_UI.line, background: "#FFFFFF", color: BEAUTY_UI.ink } as const;
const labelText = "mb-1 block text-[12px] font-medium";

function ImageUploader({ value, onChange, pending, label }: { value: string; onChange: (file: File) => void; pending: boolean; label: string }) {
  const inputId = `beauty-upload-${label.replace(/\s+/g, "-")}`;
  return (
    <div className="relative h-20 w-20 overflow-hidden rounded-md border border-dashed" style={{ borderColor: BEAUTY_UI.line, background: "#F6F3EF" }}>
      {value ? <img src={value} alt="" className="h-full w-full object-cover" /> : null}
      <label htmlFor={inputId} className="absolute inset-0 flex cursor-pointer items-center justify-center text-[10px]" style={{ color: BEAUTY_UI.sub, background: value ? "rgba(255,255,255,0.0)" : "transparent" }}>
        {!value && !pending ? <ImagePlus className="h-5 w-5" strokeWidth={1.3} /> : null}
        {pending ? <span className="rounded bg-white/90 px-1.5 py-0.5">上传中</span> : null}
      </label>
      <input
        id={inputId}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onChange(file);
        }}
      />
    </div>
  );
}

export default function BeautyAdmin() {
  const [, navigate] = useLocation();
  const [tab, setTab] = useState<"products" | "orders">("products");
  const utils = trpc.useUtils();

  const productsQuery = trpc.beauty.shop.admin.products.useQuery(undefined, { retry: false });
  const forbidden = productsQuery.error?.data?.code === "FORBIDDEN";
  const products = (productsQuery.data ?? []) as AdminProduct[];

  const [form, setForm] = useState<ProductForm | null>(null);
  const [uploading, setUploading] = useState<string>("");
  const uploadImage = trpc.beauty.shop.admin.uploadProductImage.useMutation();
  const createProduct = trpc.beauty.shop.admin.createProduct.useMutation({
    onSuccess: () => { utils.beauty.shop.admin.products.invalidate(); utils.beauty.shop.products.invalidate(); setForm(null); toast.success("商品已保存"); },
    onError: (err) => toast.error(err.message || "保存失败"),
  });
  const updateProduct = trpc.beauty.shop.admin.updateProduct.useMutation({
    onSuccess: () => { utils.beauty.shop.admin.products.invalidate(); utils.beauty.shop.products.invalidate(); setForm(null); toast.success("商品已更新"); },
    onError: (err) => toast.error(err.message || "保存失败"),
  });
  const setStatus = trpc.beauty.shop.admin.setProductStatus.useMutation({
    onSuccess: () => { utils.beauty.shop.admin.products.invalidate(); utils.beauty.shop.products.invalidate(); },
    onError: (err) => toast.error(err.message || "操作失败"),
  });

  const handleUpload = async (file: File, apply: (url: string) => void, tag: string) => {
    setUploading(tag);
    try {
      const data = await compressForUpload(file);
      const result = await uploadImage.mutateAsync({ imageData: data });
      apply(result.url);
    } catch (error: any) {
      toast.error(error?.message || "图片上传失败");
    } finally {
      setUploading("");
    }
  };

  const submitForm = () => {
    if (!form) return;
    if (!form.title.trim()) return toast.error("请填写商品名称");
    if (!form.imageUrl) return toast.error("请上传商品主图");
    const skus = form.skus.map((sku) => ({
      skuId: sku.skuId,
      name: sku.name.trim(),
      spec: sku.spec.trim(),
      priceCny: Number(sku.priceCny),
      stockQty: Number(sku.stockQty || 0),
      maxPurchaseQty: Number(sku.maxPurchaseQty || 20),
      unitLabel: sku.unitLabel.trim() || "件",
    }));
    if (skus.some((sku) => !sku.name || !Number.isFinite(sku.priceCny) || sku.priceCny <= 0)) {
      return toast.error("请完整填写每个规格的名称与售价");
    }
    const payload = {
      title: form.title.trim(),
      subtitle: form.subtitle.trim(),
      category: form.category.trim() || "美容养护",
      badge: form.badge.trim(),
      highlights: form.highlights.split(/\n+/).map((line) => line.trim()).filter(Boolean).slice(0, 10),
      imageUrl: form.imageUrl,
      detailImages: form.detailImages,
      description: form.description,
      status: form.status,
      skus,
    };
    if (form.productKey && form.version) updateProduct.mutate({ ...payload, productKey: form.productKey, version: form.version });
    else createProduct.mutate(payload);
  };

  const editing = Boolean(form);

  return (
    <div className="min-h-screen pb-16" style={{ background: BEAUTY_UI.bg, color: BEAUTY_UI.ink }}>
      <BeautyShopTopBar title="门店管理" subtitle="STORE CONSOLE" onBack={() => navigate("/beauty/profile")} />

      {forbidden ? (
        <div className="mx-auto max-w-lg px-4 py-16 text-center">
          <p className="text-[14px] font-semibold">没有门店管理权限</p>
          <p className="mt-1 text-[12px]" style={{ color: BEAUTY_UI.sub }}>请使用门店管理员账号登录。</p>
        </div>
      ) : editing && form ? (
        <div className="mx-auto max-w-lg pb-28">
          <div className="sticky top-12 z-20 flex items-center justify-between border-b bg-white px-4 py-3" style={{ borderColor: BEAUTY_UI.line }}>
            <span className="text-[14px] font-semibold">{form.productKey ? "编辑商品" : "新增商品"}</span>
            <button type="button" onClick={() => setForm(null)} aria-label="关闭" className="flex h-8 w-8 items-center justify-center" style={{ color: BEAUTY_UI.sub }}>
              <X className="h-4 w-4" strokeWidth={1.5} />
            </button>
          </div>

          <div className="space-y-3 px-3 pt-3">
            <div className="space-y-3 bg-white p-4">
              <label className="block">
                <span className={labelText}>商品名称</span>
                <input className={field} style={fieldStyle} maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="例如：奢贝舒缓修护精华" />
              </label>
              <label className="block">
                <span className={labelText}>副标题</span>
                <input className={field} style={fieldStyle} maxLength={300} value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} placeholder="例如：院线同款 · 30ml" />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className={labelText}>分类</span>
                  <input className={field} style={fieldStyle} maxLength={80} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} placeholder="美容养护" />
                </label>
                <label className="block">
                  <span className={labelText}>角标（选填）</span>
                  <input className={field} style={fieldStyle} maxLength={60} value={form.badge} onChange={(e) => setForm({ ...form, badge: e.target.value })} placeholder="院线精选" />
                </label>
              </div>
              <label className="block">
                <span className={labelText}>商品亮点（一行一条）</span>
                <textarea
                  className="w-full resize-none rounded-lg border px-3 py-2 text-[13px] outline-none focus:border-[#17130F]"
                  style={fieldStyle}
                  rows={3}
                  value={form.highlights}
                  onChange={(e) => setForm({ ...form, highlights: e.target.value })}
                  placeholder={"温和配方，适合日常护理\n院线护理同步使用"}
                />
              </label>
              <div className="flex items-center justify-between">
                <span className={labelText + " mb-0"}>上架状态</span>
                <div className="flex gap-1 rounded-full p-0.5" style={{ background: "#F1EEE9" }}>
                  {(["on_sale", "off_sale"] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => setForm({ ...form, status })}
                      className="rounded-full px-3 py-1 text-[12px] font-medium"
                      style={form.status === status ? { background: BEAUTY_UI.ink, color: "#FFFFFF" } : { color: BEAUTY_UI.sub }}
                    >
                      {status === "on_sale" ? "上架" : "下架"}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="space-y-3 bg-white p-4">
              <div>
                <span className={labelText}>商品主图</span>
                <div className="flex items-center gap-3">
                  <ImageUploader label="主图" value={form.imageUrl} pending={uploading === "main"} onChange={(file) => void handleUpload(file, (url) => setForm((prev) => (prev ? { ...prev, imageUrl: url } : prev)), "main")} />
                  <p className="text-[11px] leading-relaxed" style={{ color: BEAUTY_UI.faint }}>建议 1:1 正方形，白色或浅色背景，商品居中。</p>
                </div>
              </div>
              <div>
                <span className={labelText}>详情图（按顺序竖向无缝展示）</span>
                <div className="flex flex-wrap gap-2">
                  {form.detailImages.map((url, index) => (
                    <div key={`${url}-${index}`} className="relative h-20 w-20 overflow-hidden rounded-md" style={{ background: "#F6F3EF" }}>
                      <img src={url} alt={`详情图 ${index + 1}`} className="h-full w-full object-cover" />
                      <button
                        type="button"
                        aria-label="删除详情图"
                        onClick={() => setForm({ ...form, detailImages: form.detailImages.filter((_, i) => i !== index) })}
                        className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  <ImageUploader
                    label={`详情图-${form.detailImages.length}`}
                    value=""
                    pending={uploading === "detail"}
                    onChange={(file) => void handleUpload(file, (url) => setForm((prev) => (prev ? { ...prev, detailImages: [...prev.detailImages, url] } : prev)), "detail")}
                  />
                </div>
              </div>
              <label className="block">
                <span className={labelText}>商品介绍</span>
                <textarea
                  className="w-full resize-none rounded-lg border px-3 py-2 text-[13px] leading-relaxed outline-none focus:border-[#17130F]"
                  style={fieldStyle}
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="使用方法、适用人群、注意事项等"
                />
              </label>
            </div>

            <div className="space-y-3 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold">规格与价格</span>
                <button
                  type="button"
                  onClick={() => setForm({ ...form, skus: [...form.skus, { name: `规格 ${form.skus.length + 1}`, spec: "", priceCny: "", stockQty: "100", maxPurchaseQty: "20", unitLabel: "件" }] })}
                  className="flex items-center gap-0.5 text-[12px] font-medium"
                  style={{ color: BEAUTY_UI.accent }}
                >
                  <Plus className="h-3.5 w-3.5" /> 添加规格
                </button>
              </div>
              {form.skus.map((sku, index) => (
                <div key={sku.skuId || `new-${index}`} className="space-y-2 rounded-lg p-3" style={{ background: "#FAF8F5", border: `1px solid ${BEAUTY_UI.line}` }}>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium" style={{ color: BEAUTY_UI.sub }}>规格 {index + 1}</span>
                    {form.skus.length > 1 ? (
                      <button
                        type="button"
                        aria-label="删除规格"
                        onClick={() => setForm({ ...form, skus: form.skus.filter((_, i) => i !== index) })}
                        style={{ color: BEAUTY_UI.faint }}
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.4} />
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input className={field} style={fieldStyle} placeholder="规格名称，如 单次体验" value={sku.name} onChange={(e) => setForm({ ...form, skus: form.skus.map((row, i) => (i === index ? { ...row, name: e.target.value } : row)) })} />
                    <input className={field} style={fieldStyle} placeholder="说明，如 30分钟" value={sku.spec} onChange={(e) => setForm({ ...form, skus: form.skus.map((row, i) => (i === index ? { ...row, spec: e.target.value } : row)) })} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input className={field} style={fieldStyle} inputMode="decimal" placeholder="售价（元）" value={sku.priceCny} onChange={(e) => setForm({ ...form, skus: form.skus.map((row, i) => (i === index ? { ...row, priceCny: e.target.value } : row)) })} />
                    <input className={field} style={fieldStyle} inputMode="numeric" placeholder="库存（记入库存流水）" value={sku.stockQty} onChange={(e) => setForm({ ...form, skus: form.skus.map((row, i) => (i === index ? { ...row, stockQty: e.target.value.replace(/\D/g, "") } : row)) })} />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <input className={field} style={fieldStyle} inputMode="numeric" placeholder="每单上限" value={sku.maxPurchaseQty} onChange={(e) => setForm({ ...form, skus: form.skus.map((row, i) => (i === index ? { ...row, maxPurchaseQty: e.target.value.replace(/\D/g, "") } : row)) })} />
                    <input className={field} style={fieldStyle} placeholder="单位，如 次 / 盒" value={sku.unitLabel} onChange={(e) => setForm({ ...form, skus: form.skus.map((row, i) => (i === index ? { ...row, unitLabel: e.target.value } : row)) })} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-white px-4 pb-[max(env(safe-area-inset-bottom),10px)] pt-2.5" style={{ borderColor: BEAUTY_UI.line }}>
            <div className="mx-auto max-w-lg">
              <BeautyPrimaryButton onClick={submitForm} disabled={createProduct.isPending || updateProduct.isPending || Boolean(uploading)}>
                {createProduct.isPending || updateProduct.isPending ? "保存中..." : "保存商品"}
              </BeautyPrimaryButton>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="mx-auto max-w-lg">
            <div className="flex gap-5 border-b bg-white px-4" style={{ borderColor: BEAUTY_UI.line }}>
              {([["products", "商品"], ["orders", "订单"]] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className="border-b-2 py-3 text-[13px]"
                  style={{ borderColor: tab === key ? BEAUTY_UI.ink : "transparent", color: tab === key ? BEAUTY_UI.ink : BEAUTY_UI.faint, fontWeight: tab === key ? 600 : 400 }}
                >
                  {label}
                </button>
              ))}
            </div>
            {tab === "products" ? (
              <ProductsPanel
                loading={productsQuery.isLoading}
                products={products}
                onEdit={(product) => setForm(formFromProduct(product))}
                onToggle={(product) => setStatus.mutate({ productKey: product.productKey, status: product.status === "on_sale" ? "off_sale" : "on_sale" })}
                onNew={() => setForm(emptyForm())}
              />
            ) : (
              <OrdersPanel />
            )}
          </div>
        </>
      )}
    </div>
  );
}

function ProductsPanel({ loading, products, onEdit, onToggle, onNew }: { loading: boolean; products: AdminProduct[]; onEdit: (p: AdminProduct) => void; onToggle: (p: AdminProduct) => void; onNew: () => void }) {
  if (loading) return <div className="py-16 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>加载中...</div>;
  return (
    <div className="space-y-3 px-3 pt-3">
      <button
        type="button"
        onClick={onNew}
        className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed bg-white py-3 text-[13px] font-medium"
        style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink }}
      >
        <Plus className="h-4 w-4" strokeWidth={1.5} /> 新增商品
      </button>
      {products.length === 0 ? <p className="py-10 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>还没有商品</p> : null}
      {products.map((product) => {
        const onSale = product.status === "on_sale";
        const priceText = product.minPrice === product.maxPrice ? beautyCny(product.minPrice) : `${beautyCny(product.minPrice)} - ${beautyCny(product.maxPrice)}`;
        return (
          <div key={product.productKey} className="flex gap-3 bg-white p-3">
            <div className="h-[72px] w-[72px] shrink-0 overflow-hidden rounded-md" style={{ background: "#F1EEE9" }}>
              {product.imageUrl ? <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" /> : null}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start gap-2">
                <p className="line-clamp-2 flex-1 text-[13px] font-medium leading-[17px]">{product.name}</p>
                <span
                  className="shrink-0 rounded-sm px-1.5 py-0.5 text-[10px] font-medium"
                  style={onSale ? { background: BEAUTY_UI.accentSoft, color: BEAUTY_UI.accent } : { background: "#F1EEE9", color: BEAUTY_UI.faint }}
                >
                  {onSale ? "在售" : "已下架"}
                </span>
              </div>
              <p className="mt-0.5 text-[11px]" style={{ color: BEAUTY_UI.faint }}>{product.category} · {product.skus.length} 个规格 · 库存 {product.stock}</p>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-[14px] font-semibold" style={{ color: BEAUTY_UI.accent }}>{priceText}</span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => onToggle(product)} className="rounded-full border px-3 py-1 text-[12px]" style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.ink }}>
                    {onSale ? "下架" : "上架"}
                  </button>
                  <button type="button" onClick={() => onEdit(product)} className="flex items-center gap-0.5 px-3 py-1 text-[12px] font-medium text-white" style={{ background: BEAUTY_UI.ink }}>
                    <Pencil className="h-3 w-3" strokeWidth={1.6} /> 编辑
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

const ORDER_FILTERS = [
  { key: "all", label: "全部" },
  { key: "paid", label: "待发货" },
  { key: "refund_requested", label: "撤销申请" },
  { key: "shipped", label: "已发货" },
  { key: "completed", label: "已完成" },
  { key: "cancelled", label: "已撤销" },
];

function OrdersPanel() {
  const utils = trpc.useUtils();
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const queryInput = useMemo(() => ({ status, search: search.trim(), limit: 100 }), [status, search]);
  const ordersQuery = trpc.beauty.shop.admin.orders.useQuery(queryInput);
  const orders = (ordersQuery.data ?? []) as AdminOrder[];
  const [shipFor, setShipFor] = useState<{ id: number; trackingNo: string; trackingCompany: string } | null>(null);
  const [confirm, setConfirm] = useState<{ id: number; action: "cancel" | "delete" } | null>(null);
  const [rejecting, setRejecting] = useState<{ id: number; note: string } | null>(null);

  const refresh = () => {
    utils.beauty.shop.admin.orders.invalidate();
    utils.beauty.shop.admin.products.invalidate();
  };
  const ship = trpc.beauty.shop.admin.ship.useMutation({
    onSuccess: () => { refresh(); setShipFor(null); toast.success("已发货"); },
    onError: (err) => toast.error(err.message || "发货失败"),
  });
  const cancelOrder = trpc.beauty.shop.admin.cancelOrder.useMutation({
    onSuccess: (result: any) => {
      refresh();
      toast.success(result?.refunded?.length ? "已撤销，款项已原路退回钱包" : "订单已撤销");
    },
    onError: (err) => toast.error(err.message || "撤销失败"),
  });
  const reviewCancel = trpc.beauty.shop.admin.reviewCancel.useMutation({
    onSuccess: (result: any) => {
      refresh();
      toast.success(result?.refunded?.length ? "已同意撤销，款项已原路退回钱包" : "已拒绝撤销申请");
      setRejecting(null);
    },
    onError: (err) => toast.error(err.message || "处理失败"),
  });
  const completeOrder = trpc.beauty.shop.admin.completeOrder.useMutation({
    onSuccess: () => { refresh(); toast.success("已确认完成"); },
    onError: (err) => toast.error(err.message || "操作失败"),
  });
  const deleteOrder = trpc.beauty.shop.admin.deleteOrder.useMutation({
    onSuccess: () => { refresh(); toast.success("订单已删除"); },
    onError: (err) => toast.error(err.message || "删除失败"),
  });

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: orders.length };
    for (const order of orders) map[order.status] = (map[order.status] || 0) + 1;
    return map;
  }, [orders]);

  const assetLabel = (code: string) => (code === "CNY" ? "人民币余额" : code);

  return (
    <div className="space-y-3 px-3 pt-3">
      <div className="flex items-center gap-2 rounded-lg border bg-white px-3" style={fieldStyle}>
        <Search className="h-4 w-4 shrink-0" strokeWidth={1.4} style={{ color: BEAUTY_UI.faint }} />
        <input
          className="h-10 flex-1 bg-transparent text-[13px] outline-none"
          placeholder="订单号、收货人、电话、物流单号"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="scrollbar-hide flex gap-2 overflow-x-auto">
        {ORDER_FILTERS.map((item) => {
          const active = status === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setStatus(item.key)}
              className="shrink-0 border px-3 py-1 text-[12px]"
              style={{
                borderColor: active ? BEAUTY_UI.ink : BEAUTY_UI.line,
                background: active ? BEAUTY_UI.ink : "#FFFFFF",
                color: active ? "#FFFFFF" : BEAUTY_UI.sub,
              }}
            >
              {item.label}{status === "all" && item.key !== "all" && counts[item.key] ? ` ${counts[item.key]}` : ""}
            </button>
          );
        })}
      </div>

      {ordersQuery.isLoading ? <div className="py-12 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>加载中...</div> : null}
      {!ordersQuery.isLoading && orders.length === 0 ? <p className="py-10 text-center text-[13px]" style={{ color: BEAUTY_UI.faint }}>暂无订单</p> : null}

      {orders.map((order) => {
        const shipping = shipFor?.id === order.id;
        const confirming = confirm?.id === order.id;
        return (
          <div key={order.id} className="bg-white">
            <div className="flex items-center justify-between border-b px-4 py-2.5 text-[12px]" style={{ borderColor: BEAUTY_UI.line }}>
              <span className="truncate pr-2" style={{ color: BEAUTY_UI.sub }}>{order.orderNo}</span>
              <span className="shrink-0 font-semibold" style={{ color: order.status === "cancelled" ? BEAUTY_UI.faint : order.status === "refund_requested" ? BEAUTY_UI.gold : BEAUTY_UI.accent }}>{order.statusLabel}</span>
            </div>
            <div className="space-y-2 px-4 py-3">
              {order.items.map((item, index) => (
                <div key={`${order.id}-${index}`} className="flex items-center gap-2.5">
                  <div className="h-10 w-10 shrink-0 overflow-hidden rounded" style={{ background: "#F1EEE9" }}>
                    {item.imageUrl ? <img src={item.imageUrl} alt={item.productName} className="h-full w-full object-cover" /> : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="line-clamp-1 text-[12px] font-medium">{item.productName}</p>
                    {beautySkuLine(item) ? <p className="line-clamp-1 text-[11px]" style={{ color: BEAUTY_UI.faint }}>{beautySkuLine(item)}</p> : null}
                  </div>
                  <span className="shrink-0 text-[12px]" style={{ color: BEAUTY_UI.sub }}>{beautyCny(item.priceCny)} × {item.qty}</span>
                </div>
              ))}
              <div className="pt-1 text-[12px] leading-relaxed" style={{ color: BEAUTY_UI.sub }}>
                <p>{order.receiverName} {order.receiverPhone}</p>
                <p className="line-clamp-2">{order.receiverAddress}</p>
                {order.buyerNote ? <p className="mt-0.5">备注：{order.buyerNote}</p> : null}
                {order.trackingNo ? <p className="mt-0.5" style={{ color: BEAUTY_UI.ink }}>物流：{order.trackingCompany} {order.trackingNo}</p> : null}
                {(order.status === "refund_requested" || order.status === "cancelled") && order.refundReason ? (
                  <p className="mt-0.5 px-2 py-1.5 text-[12px]" style={{ background: "#FBF6EC", color: "#7A5E33" }}>
                    撤销原因：{order.refundReason}{order.status === "cancelled" ? "（已同意）" : ""}
                  </p>
                ) : null}
                {order.status !== "refund_requested" && order.refundAdminNote ? (
                  <p className="mt-0.5 text-[11px]" style={{ color: BEAUTY_UI.faint }}>撤销处理备注：{order.refundAdminNote}</p>
                ) : null}
                {order.walletPayments.length ? (
                  <p className="mt-0.5 text-[11px]" style={{ color: BEAUTY_UI.faint }}>
                    {order.walletPayments.map((payment) => `${assetLabel(payment.assetCode)} ${payment.amount}${payment.refunded ? "（已退）" : ""}`).join(" · ")}
                  </p>
                ) : null}
              </div>
              <div className="flex justify-between border-t pt-2.5 text-[13px]" style={{ borderColor: BEAUTY_UI.line }}>
                <span style={{ color: BEAUTY_UI.sub }}>实付</span>
                <span className="font-semibold">{beautyCny(order.totalCny)}</span>
              </div>
            </div>

            {rejecting?.id === order.id ? (
              <div className="space-y-2 border-t px-4 py-3" style={{ borderColor: BEAUTY_UI.line }}>
                <input
                  className={field}
                  style={fieldStyle}
                  placeholder="拒绝原因（选填），会展示给客户"
                  maxLength={500}
                  value={rejecting.note}
                  onChange={(e) => setRejecting({ id: order.id, note: e.target.value })}
                />
                <div className="flex gap-2">
                  <button type="button" className="h-9 flex-1 border text-[13px]" style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }} onClick={() => setRejecting(null)}>取消</button>
                  <button
                    type="button"
                    className="h-9 flex-1 text-[13px] font-semibold"
                    style={{ border: `1px solid ${BEAUTY_UI.accent}`, color: BEAUTY_UI.accent }}
                    disabled={reviewCancel.isPending}
                    onClick={() => reviewCancel.mutate({ id: order.id, approve: false, note: rejecting.note.trim() || undefined })}
                  >
                    确认拒绝
                  </button>
                </div>
              </div>
            ) : shipping ? (
              <div className="space-y-2 border-t px-4 py-3" style={{ borderColor: BEAUTY_UI.line }}>
                <input className={field} style={fieldStyle} placeholder="物流公司（选填）" value={shipFor.trackingCompany} onChange={(e) => setShipFor({ ...shipFor, trackingCompany: e.target.value })} />
                <input className={field} style={fieldStyle} placeholder="物流单号" value={shipFor.trackingNo} onChange={(e) => setShipFor({ ...shipFor, trackingNo: e.target.value })} />
                <div className="flex gap-2">
                  <button type="button" className="h-9 flex-1 rounded-full border text-[13px]" style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }} onClick={() => setShipFor(null)}>取消</button>
                  <button
                    type="button"
                    className="h-9 flex-1 rounded-full text-[13px] font-semibold text-white"
                    style={{ background: BEAUTY_UI.ink }}
                    disabled={ship.isPending}
                    onClick={() => ship.mutate({ id: order.id, trackingNo: shipFor.trackingNo, trackingCompany: shipFor.trackingCompany || undefined })}
                  >
                    确认发货
                  </button>
                </div>
              </div>
            ) : confirming ? (
              <div className="flex items-center gap-2 border-t px-4 py-3" style={{ borderColor: BEAUTY_UI.line }}>
                <span className="mr-auto text-[12px]" style={{ color: BEAUTY_UI.sub }}>
                  {confirm?.action === "cancel" ? "撤销后款项原路退回钱包" : "删除后统一订单中心仍保留记录"}
                </span>
                <button type="button" className="px-2 text-[13px]" style={{ color: BEAUTY_UI.faint }} onClick={() => setConfirm(null)}>取消</button>
                <button
                  type="button"
                  className="px-4 py-1.5 text-[13px] font-semibold text-white"
                  style={{ background: BEAUTY_UI.accent }}
                  disabled={cancelOrder.isPending || deleteOrder.isPending}
                  onClick={() => {
                    if (confirming.action === "cancel") cancelOrder.mutate({ id: order.id });
                    else deleteOrder.mutate({ id: order.id });
                    setConfirm(null);
                  }}
                >
                  确认
                </button>
              </div>
            ) : (
              <div className="flex justify-end gap-2 border-t px-4 py-3" style={{ borderColor: BEAUTY_UI.line }}>
                {order.status === "paid" ? (
                  <>
                    <button type="button" className="border px-3.5 py-1.5 text-[12px] font-medium" style={{ borderColor: BEAUTY_UI.accent, color: BEAUTY_UI.accent }} onClick={() => setConfirm({ id: order.id, action: "cancel" })}>撤销</button>
                    <button type="button" className="px-3.5 py-1.5 text-[12px] font-semibold text-white" style={{ background: BEAUTY_UI.ink }} onClick={() => setShipFor({ id: order.id, trackingNo: "", trackingCompany: "" })}>发货</button>
                  </>
                ) : null}
                {order.status === "refund_requested" ? (
                  <>
                    <button type="button" className="border px-3.5 py-1.5 text-[12px] font-medium" style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }} onClick={() => setRejecting({ id: order.id, note: "" })}>拒绝</button>
                    <button type="button" className="px-3.5 py-1.5 text-[12px] font-semibold text-white" style={{ background: BEAUTY_UI.accent }} disabled={reviewCancel.isPending} onClick={() => reviewCancel.mutate({ id: order.id, approve: true })}>同意撤销并退款</button>
                  </>
                ) : null}
                {order.status === "shipped" ? (
                  <button type="button" className="px-3.5 py-1.5 text-[12px] font-semibold text-white" style={{ background: BEAUTY_UI.ink }} disabled={completeOrder.isPending} onClick={() => completeOrder.mutate({ id: order.id })}>确认完成</button>
                ) : null}
                {order.status === "cancelled" ? (
                  <button type="button" className="rounded-full border px-3.5 py-1.5 text-[12px] font-medium" style={{ borderColor: BEAUTY_UI.line, color: BEAUTY_UI.sub }} onClick={() => setConfirm({ id: order.id, action: "delete" })}>删除</button>
                ) : null}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
