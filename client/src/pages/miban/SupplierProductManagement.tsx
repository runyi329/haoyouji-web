import { useRef, useState, type ReactNode } from "react";
import { assertD19PhysicalQuotaSellable, assertD19PhysicalQuotaStock } from "@shared/miban-architecture-d19-physical-quota";
import { Edit3, Loader2, Package } from "lucide-react";
import { trpc } from "@/lib/trpc";
import type { ProductBasicsAdminRecord } from "@shared/miban-product-basics";
import type { SupplierProductDTO } from "@shared/miban-supplier";
import { MibanImage } from "./MibanImage";
import ProductBasicsEditor from "./ProductBasicsEditor";
import { MibanPublishNewD38 } from "./MibanPublishNew-d38";

// Local contract type until the shared router types are joined by the parent.
export type ProductManagementRecord = ProductBasicsAdminRecord & {
  permissions: { canEditBasics: boolean; canManageListing: boolean };
  listingSkus: { id: string; isActive: boolean; stockQty: number }[];
};
type ListingInput = {
  storefront: "miban-limited";
  productKey: string;
  skuId: string;
  isActive: boolean;
  expectedIsActive: boolean;
  requestId: string;
};
const storefront = "miban-limited" as const;
const buttonClass = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-orange-200 px-3 py-2 text-sm font-semibold text-orange-600 disabled:cursor-not-allowed disabled:opacity-50";

function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div role={error ? "alert" : "status"} className={`min-w-0 break-words rounded-xl p-3 text-xs leading-5 ${error ? "bg-red-50 text-red-700" : "bg-orange-50 text-orange-700"}`}>{children}</div>;
}
export function supplierManagedProducts(records: ProductManagementRecord[], assigned: SupplierProductDTO[]): ProductManagementRecord[] {
  const keys = new Set(assigned.map(product => product.productKey));
  // The current workspace limits the selected subject; the management response
  // grants capabilities. Neither names nor a client-supplied actor grant access.
  return records.filter(record => keys.has(record.productKey) && (record.permissions?.canEditBasics === true || record.permissions?.canManageListing === true));
}
export function supplierListingBlockReason(record: ProductManagementRecord, skuId: string): string | null {
  const listing = record.listingSkus?.find(sku => sku.id === skuId);
  const sku = record.skus.find(item => item.id === skuId);
  if (!listing || !sku) return "运营上下架信息未就绪，请刷新目录。";
  if (listing.isActive) return null; // Downlisting never requires positive stock.
  try { assertD19PhysicalQuotaSellable(sku); assertD19PhysicalQuotaStock(listing.stockQty); }
  catch (error) { return error instanceof Error ? error.message : "实物额度待平台核对"; }
  if (listing.stockQty === 0) return "库存为 0，请联系管理员设置库存后再上架。";
  if (!Number.isSafeInteger(listing.stockQty) || listing.stockQty < -1) return "运营库存未就绪，请联系管理员核对。";
  if (record.baseProduct.status !== "on_sale") return "商品当前不是在售状态，请联系管理员处理。";
  if (!sku.active) return "规格基础资料已停用，请先由有编辑权限的人员启用资料。";
  return null;
}

export default function SupplierProductManagement({ supplierId, ready, products, children, onChanged }: {
  supplierId: number;
  ready: boolean;
  products: SupplierProductDTO[];
  children: ReactNode;
  onChanged?: () => void;
}) {
  const catalog = trpc.productBasics.managementCatalog.useQuery({ storefront, supplierId }, {
    enabled: ready,
    retry: false,
    refetchOnWindowFocus: true,
    staleTime: 0,
  });
  const listingMutation = trpc.productBasics.setListing.useMutation({ retry: false });
  const utils = trpc.useUtils();
  const [editing, setEditing] = useState<ProductManagementRecord | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [finishing, setFinishing] = useState(false);
  const [committedListings, setCommittedListings] = useState<Record<string, boolean>>({});
  const submitGuard = useRef(false);
  const request = useRef<{ fingerprint: string; input: ListingInput } | null>(null);
  const records = supplierManagedProducts(catalog.data?.products ?? [], products);
  const catalogReady = ready && catalog.isSuccess && !catalog.error && !catalog.isFetching;
  const busy = listingMutation.isPending || finishing;
  const editReady = catalogReady && !!records.find(record => record.productKey === editing?.productKey && record.permissions.canEditBasics === true);

  async function refreshCatalogs() {
    return Promise.allSettled([
      utils.productBasics.managementCatalog.invalidate(),
      utils.productBasics.catalog.invalidate(),
      utils.productBasics.adminCatalog.invalidate(),
      utils.limitedProduct.adminCatalog.invalidate(),
      utils.limitedProduct.publicAvailability.invalidate(),
      utils.benefits.catalog.invalidate(),
      utils.supplier.workspace.invalidate(),
      utils.supplier.adminCatalog.invalidate(),
      utils.supplier.access.invalidate(),
    ]);
  }
  async function setListing(record: ProductManagementRecord, skuId: string) {
    if (submitGuard.current || busy || !catalogReady || editing) return;
    const current = records.find(item => item.productKey === record.productKey);
    const listing = current?.listingSkus.find(sku => sku.id === skuId);
    if (!current || current.permissions.canManageListing !== true || !listing) return;
    const key = `${current.productKey}:${skuId}`;
    if (key in committedListings && committedListings[key] !== listing.isActive) {
      setError("操作已保存，目录尚未刷新，请先重新读取目录。");
      return;
    }
    const reason = supplierListingBlockReason(current, skuId);
    if (reason) { setError(reason); return; }
    const fingerprint = JSON.stringify([current.productKey, skuId, listing.isActive, !listing.isActive]);
    let input: ListingInput;
    try {
      input = request.current?.fingerprint === fingerprint ? request.current.input : {
        storefront, productKey: current.productKey, skuId,
        isActive: !listing.isActive, expectedIsActive: listing.isActive, requestId: crypto.randomUUID(),
      };
    } catch {
      setError("浏览器未能生成安全请求标识，请刷新后重试。");
      return;
    }
    request.current = { fingerprint, input };
    submitGuard.current = true;
    setError("");
    setNotice("");
    try {
      const result = await listingMutation.mutateAsync(input);
      setCommittedListings(previous => ({ ...previous, [key]: result.isActive }));
      setFinishing(true);
      const refreshed = await refreshCatalogs();
      setNotice(`${result.isActive ? "已上架" : "已下架"}此规格。${refreshed.some(item => item.status === "rejected") ? "操作已保存，但部分目录刷新失败，请重新读取；不要重复提交。" : "真实商品目录与购买可用状态已刷新。"}`);
      onChanged?.();
      request.current = null;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "上下架失败，请稍后重试。";
      const code = typeof cause === "object" && cause !== null && "data" in cause ? (cause as { data?: { code?: string } }).data?.code : undefined;
      setError(code === "CONFLICT" ? `上下架状态已变化，未覆盖他人操作。${message} 请重新读取目录后核对。` : message);
      if (code === "CONFLICT" || code === "FORBIDDEN") await Promise.allSettled([
        utils.productBasics.managementCatalog.invalidate(),
        utils.supplier.access.invalidate(),
        utils.supplier.workspace.invalidate(),
      ]);
    } finally {
      submitGuard.current = false;
      setFinishing(false);
    }
  }

  return <div className="min-w-0 space-y-3" onSubmitCapture={event => {
    if (editing && !editReady) { event.preventDefault(); event.stopPropagation(); setError("当前授权或目录未就绪，暂不可保存；编辑草稿已保留。"); }
  }} onClickCapture={event => {
    // React portal events still bubble here. Keep draft fields and close actions
    // usable, but fail closed for the editor's submit button when access changes.
    if (editing && !editReady && event.target instanceof Element && event.target.closest('button[type="submit"]')) {
      event.preventDefault(); event.stopPropagation(); setError("当前授权或目录未就绪，暂不可保存；编辑草稿已保留。");
    }
  }}>
    <Notice>商品基础资料与按 SKU 上下架为两个独立授权，仅显示服务端允许的操作。库存、奖金不可在此编辑；新增套餐须联系管理员设置库存后再上架。</Notice>
    {notice && <Notice>{notice}</Notice>}
    {error && <Notice error>{error}</Notice>}
    {!ready && <Notice>供货商已停用或工作台尚未就绪，当前仅只读展示商品。</Notice>}
    {catalog.error && <Notice error>商品权限目录读取失败：{catalog.error.message}。当前不允许商品操作，已有编辑草稿保留。</Notice>}
    {ready && catalog.isLoading && <p role="status" className="py-3 text-center text-sm text-gray-400">正在读取真实商品权限…</p>}
    {catalog.isFetching && catalog.data && <p role="status" className="text-xs text-gray-400">正在校验最新商品权限，操作暂不可用…</p>}
    {ready && <button type="button" className={buttonClass} disabled={busy || catalog.isFetching} onClick={() => void catalog.refetch()}>重新读取商品权限与上下架状态</button>}
    {catalog.isSuccess && !catalog.error && ready && records.length ? records.map(record => <article key={record.productKey} className="min-w-0 space-y-3 rounded-2xl border border-gray-100 bg-white p-4">
      <div className="flex items-start gap-3">
        {record.baseProduct.detail.productImage ? <MibanImage src={record.baseProduct.detail.productImage} variant="thumbnail" alt={record.name} width={64} height={64} className="h-16 w-16 shrink-0 rounded-xl bg-gray-50 object-cover" /> : <Package className="h-16 w-16 shrink-0 rounded-xl bg-gray-50 p-4 text-gray-300" />}
        <div className="min-w-0 flex-1"><h3 className="break-words text-sm font-semibold">{record.name}</h3><p className="mt-1 break-words text-xs text-gray-400">{record.baseProduct.brand} · {record.baseProduct.category}</p><p className="mt-2 text-xs leading-5 text-orange-600">{[record.permissions.canEditBasics === true ? "可编辑基础资料" : "基础资料只读", record.permissions.canManageListing === true ? "可按 SKU 上下架" : "上下架只读"].join(" · ")}</p></div>
      </div>
      {record.permissions.canEditBasics === true && <button type="button" className={`${buttonClass} w-full`} disabled={!catalogReady || busy || !!editing} onClick={() => { if (!submitGuard.current && catalogReady && !busy) { setError(""); setEditing(record); } }}><Edit3 className="h-4 w-4" />编辑基础信息</button>}
      <div className="space-y-2">{record.skus.map(sku => {
        const listing = record.listingSkus.find(item => item.id === sku.id);
        const blocked = supplierListingBlockReason(record, sku.id);
        const key = `${record.productKey}:${sku.id}`;
        const awaitingRefresh = !!listing && key in committedListings && committedListings[key] !== listing.isActive;
        return <div key={sku.id} className="min-w-0 space-y-2 rounded-xl bg-gray-50 p-3">
          <div className="flex items-start justify-between gap-2"><p className="min-w-0 break-words text-sm font-medium">{sku.name}</p><p className="shrink-0 text-sm font-semibold text-orange-600">¥{sku.priceCny.toFixed(2)}</p></div>
          <p className="break-words text-xs leading-5 text-gray-500">每份 {sku.quantityPerOrder} {sku.unitLabel} · {sku.netContentText}<br />{listing ? `运营${listing.isActive ? "已上架" : "已下架"} · 库存${listing.stockQty === -1 ? "不限量" : listing.stockQty}` : "运营状态未就绪"} · 资料{sku.active ? "启用" : "停用"}</p>
          {record.permissions.canManageListing === true && <>
            {blocked && <p className="text-xs leading-5 text-orange-700">{blocked}</p>}
            {awaitingRefresh && <p className="text-xs leading-5 text-orange-700">操作已保存，请重新读取最新状态后继续。</p>}
            <button type="button" aria-label={`${listing?.isActive ? "下架" : "上架"}规格 ${sku.name}`} className={`${buttonClass} w-full`} disabled={!catalogReady || busy || !!editing || !!blocked || awaitingRefresh} onClick={() => void setListing(record, sku.id)}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{listing?.isActive ? "下架此规格" : "上架此规格"}</button>
          </>}
        </div>;
      })}</div>
      {record.permissions.canManageListing === true && <MibanPublishNewD38 key={`d38:${supplierId}:${record.productKey}`} productKey={record.productKey} ready={catalogReady && !busy && !editing} />}
    </article>) : <><Notice>当前没有已启用的商品操作授权，以下为已分配品类的只读商品目录。</Notice>{children}</>}
    {editing && <ProductBasicsEditor key={editing.productKey} record={editing} onClose={() => setEditing(null)} loadLatest={async () => {
      const latest = (await utils.productBasics.managementCatalog.fetch({ storefront, supplierId })).products.find(item => item.productKey === editing.productKey);
      if (!latest || !latest.permissions.canEditBasics) throw new Error("当前商品编辑授权已撤销或不存在，草稿仍保留");
      return latest;
    }} onSaved={() => { void refreshCatalogs().then(results => { setNotice(results.some(result => result.status === "rejected") ? "基础资料已保存，部分目录刷新失败，请手动刷新。" : "基础资料已保存，商品管理目录已刷新。"); onChanged?.(); }); }} />}
    {editing && !editReady && <div role="alert" className="fixed bottom-[128px] left-1/2 z-[82] w-[calc(100%-24px)] max-w-[456px] -translate-x-1/2 rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs leading-5 text-orange-700">当前授权或目录未就绪，暂不可保存；草稿仍保留，可等待刷新或取消编辑。</div>}
  </div>;
}
