import { useMemo, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { AlertCircle, Barcode, CheckCircle2, ChevronRight, Search, ScanLine, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button, EmptyState, Loading, PageShell, TopBar, inputStyle } from "./WangkaUi";
import { WK, money, wkPath } from "./wangka-theme";
import { WangkaScanner } from "./WangkaScanner";

const LIST_PATH = wkPath("/admin/barcodes");
const ADMIN_PATH = `${wkPath("/admin")}?tab=products`;

type ProductRow = {
  key: string;
  title: string;
  image: string;
  brand: string;
  skus: Array<{ id: string; name: string; priceCny: number; stockQty: number }>;
  skuCount: number;
  boundSkuCount: number;
  boundCodes: Array<{ id: string; code: string; skuName: string }>;
  ratio: number;
};

type BindingFilter = "all" | "unbound" | "bound";

function StatCard({ label, value, color }: { label: string; value: number | string; color: string }) {
  return (
    <div className="rounded-[18px] px-3 py-3" style={{ background: WK.paper }}>
      <div className="text-[21px] font-bold leading-none" style={{ color }}>{value}</div>
      <div className="mt-1.5 text-[10px]" style={{ color: WK.muted }}>{label}</div>
    </div>
  );
}

function BindingBadge({ bound, total }: { bound: number; total: number }) {
  const complete = total > 0 && bound >= total;
  const partial = bound > 0 && !complete;
  const color = complete ? WK.success : partial ? WK.warning : WK.primary;
  const background = complete ? WK.successSoft : partial ? WK.warningSoft : WK.primarySoft;
  return (
    <span className="shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold" style={{ background, color }}>
      {complete ? "已绑定" : partial ? "部分绑定" : "未绑定"}
    </span>
  );
}

export function WangkaBarcodeAdminPage() {
  const context = trpc.wangka.myContext.useQuery(undefined, { retry: 1 });
  if (context.isLoading && !context.data) {
    return (
      <PageShell>
        <TopBar title="绑定条形码" back={() => window.history.back()} />
        <Loading text="正在验证管理员身份…" />
      </PageShell>
    );
  }
  if (!context.data?.member.isAdmin) {
    return (
      <PageShell>
        <TopBar title="绑定条形码" back={() => window.history.back()} />
        <EmptyState title="没有管理权限" description="当前账号不是旺咔管理员，无法维护商品条形码。" />
      </PageShell>
    );
  }
  return <BarcodeAdminContent />;
}

function BarcodeAdminContent() {
  const [location, navigate] = useLocation();
  const search = useSearch();
  const fromInventory = new URLSearchParams(search).get("from") === "inventory";
  const rest = location.startsWith(LIST_PATH) ? location.slice(LIST_PATH.length).replace(/^\//, "") : "";
  const productKey = rest ? decodeURIComponent(rest.split("/")[0]) : "";
  const listPath = fromInventory ? `${LIST_PATH}?from=inventory` : LIST_PATH;
  const backPath = fromInventory ? `${wkPath("/admin")}?tab=inventory` : ADMIN_PATH;
  return (
    <PageShell className="pb-10">
      <TopBar
        title="绑定条形码"
        back={() => navigate(productKey ? listPath : backPath)}
      />
      <main className="px-4 pt-3">
        {productKey ? <ProductBarcodeDetail productKey={productKey} /> : <BarcodeProductList origin={fromInventory ? "inventory" : undefined} />}
      </main>
    </PageShell>
  );
}

export function BarcodeProductList({ embedded = false, origin }: { embedded?: boolean; origin?: "inventory" }) {
  const [, navigate] = useLocation();
  const products = trpc.wangka.admin.products.useQuery(undefined, { retry: 1 });
  const barcodes = trpc.wangka.admin.barcodes.useQuery(undefined, { retry: 1 });
  const [keyword, setKeyword] = useState("");
  const [filter, setFilter] = useState<BindingFilter>("all");

  const rows = useMemo<ProductRow[]>(() => {
    const barcodeList = barcodes.data || [];
    return (products.data || []).map((product: any) => {
      const skuIds = new Set((product.skus || []).map((sku: any) => sku.id));
      const boundSkuIds = new Set(
        barcodeList
          .filter((barcode: any) => barcode.productKey === product.key && skuIds.has(barcode.skuId))
          .map((barcode: any) => barcode.skuId)
      );
      const skuCount = (product.skus || []).length;
      const boundSkuCount = boundSkuIds.size;
      const boundCodes = barcodeList
        .filter((barcode: any) => barcode.productKey === product.key && skuIds.has(barcode.skuId))
        .map((barcode: any) => ({
          id: barcode.id,
          code: barcode.code,
          skuName: (product.skus || []).find((sku: any) => sku.id === barcode.skuId)?.name || "",
        }));
      return {
        ...product,
        skuCount,
        boundSkuCount,
        boundCodes,
        ratio: skuCount ? boundSkuCount / skuCount : 0,
      };
    });
  }, [products.data, barcodes.data]);

  const stats = useMemo(() => ({
    total: rows.length,
    bound: rows.filter((row) => row.boundSkuCount > 0).length,
    unbound: rows.filter((row) => row.boundSkuCount === 0).length,
  }), [rows]);
  const loading = products.isLoading || barcodes.isLoading;

  const filtered = useMemo(() => {
    const query = keyword.trim().toLowerCase();
    let list = query
      ? rows.filter((row) => [row.title, row.brand, ...(row.skus || []).map((sku) => sku.name)].join(" ").toLowerCase().includes(query))
      : rows;
    if (filter === "unbound") list = list.filter((row) => row.boundSkuCount === 0);
    if (filter === "bound") list = list.filter((row) => row.boundSkuCount > 0);
    // 未绑定的商品自动排在最前面，部分绑定次之，全部绑定排最后。
    return [...list].sort((a, b) => a.ratio - b.ratio);
  }, [rows, keyword, filter]);

  return (
    <div className="space-y-3">
      {!embedded ? (
        <section className="rounded-[22px] p-3.5" style={{ background: WK.paper }}>
          <div className="flex items-start gap-2.5">
            <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: WK.primarySoft, color: WK.primary }}>
              <Barcode size={18} />
            </div>
            <div>
              <div className="text-[14px] font-bold" style={{ color: WK.ink }}>商品条形码管理</div>
              <div className="mt-0.5 text-[10px] leading-4" style={{ color: WK.muted }}>给已有商品绑定包装上的厂家条形码，未绑定的商品会优先排在前面。</div>
            </div>
          </div>
        </section>
      ) : null}

      <section className="grid grid-cols-3 gap-2">
        <StatCard label="商品总数" value={loading ? "—" : stats.total} color={WK.ink} />
        <StatCard label="已绑定" value={loading ? "—" : stats.bound} color={WK.success} />
        <StatCard label="未绑定" value={loading ? "—" : stats.unbound} color={WK.primary} />
      </section>

      <div className="grid grid-cols-3 gap-1.5">
        {([
          { key: "all" as const, label: "全部", count: stats.total },
          { key: "unbound" as const, label: "未绑定", count: stats.unbound },
          { key: "bound" as const, label: "已绑定", count: stats.bound },
        ]).map((item) => {
          const active = filter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className="rounded-xl py-2 text-[10px] font-semibold"
              style={{
                background: active ? WK.primarySoft : WK.paper,
                color: active ? WK.primaryDark : WK.muted,
                border: `1px solid ${active ? WK.primary : WK.line}`,
              }}
              aria-pressed={active}
            >
              {item.label} {loading ? "—" : item.count}
            </button>
          );
        })}
      </div>

      <div className="flex h-11 items-center gap-2 rounded-[14px] border bg-white px-3" style={{ borderColor: WK.line }}>
        <Search size={15} style={{ color: WK.muted }} />
        <input
          value={keyword}
          onChange={(event) => setKeyword(event.target.value)}
          placeholder="搜索商品名称、品牌或规格"
          className="min-w-0 flex-1 bg-transparent text-[12px] outline-none"
          style={{ color: WK.text }}
        />
        {keyword ? (
          <button type="button" onClick={() => setKeyword("")} className="grid h-7 w-7 place-items-center rounded-full" style={{ background: WK.canvas, color: WK.muted }} aria-label="清空搜索">
            <X size={13} />
          </button>
        ) : null}
      </div>

      <div className="flex items-center justify-between px-0.5">
        <div className="text-[11px] font-semibold" style={{ color: WK.text }}>商品列表</div>
        <div className="text-[9px]" style={{ color: WK.subtle }}>
          {loading ? "正在读取…" : `${filter === "all" ? "未绑定优先" : filter === "unbound" ? "仅看未绑定" : "仅看已绑定"} · ${filtered.length} 个`}
        </div>
      </div>

      {loading ? <Loading text="正在读取商品和条形码…" /> : null}
      {!loading && !filtered.length ? (
        <EmptyState
          title={keyword ? "没有找到商品" : filter === "bound" ? "还没有已绑定商品" : filter === "unbound" ? "全部商品都已绑定" : "还没有商品"}
          description={keyword ? "换个关键词试试。" : filter === "bound" ? "点进商品，扫描包装上的厂家条形码即可绑定。" : filter === "unbound" ? "所有商品都已经有厂家条形码。" : "先在商品管理里添加商品，再回来绑定条形码。"}
        />
      ) : null}

      {!loading ? <div className="space-y-2">
        {filtered.map((row) => (
          <button
            key={row.key}
            type="button"
            onClick={() => navigate(`${LIST_PATH}/${encodeURIComponent(row.key)}${origin === "inventory" ? "?from=inventory" : ""}`)}
            className="flex w-full items-center gap-3 rounded-[20px] p-3 text-left active:scale-[0.99]"
            style={{ background: WK.paper }}
          >
            <img src={row.image} alt={row.title} className="h-14 w-14 shrink-0 rounded-xl object-cover" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[9px] font-semibold" style={{ color: WK.primary }}>{row.brand}</span>
                <BindingBadge bound={row.boundSkuCount} total={row.skuCount} />
              </div>
              <div className="mt-0.5 line-clamp-2 text-[12px] font-bold leading-5" style={{ color: WK.ink }}>{row.title}</div>
              <div className="mt-1 text-[9px]" style={{ color: WK.muted }}>{row.skuCount} 个规格 · 已绑定 {row.boundSkuCount} 个</div>
              {row.boundCodes.length ? (
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {row.boundCodes.slice(0, 4).map((barcode) => (
                    <span
                      key={barcode.id}
                      className="max-w-full break-all rounded-md bg-white px-1.5 py-0.5 font-mono text-[10px] leading-4"
                      style={{ color: WK.text, border: `1px solid ${WK.line}` }}
                      title={barcode.skuName ? `${barcode.skuName}：${barcode.code}` : barcode.code}
                    >
                      <span className="font-sans" style={{ color: WK.muted }}>条码 </span>{barcode.code}
                    </span>
                  ))}
                  {row.boundCodes.length > 4 ? (
                    <span className="rounded-md px-1.5 py-0.5 text-[9px] leading-4" style={{ background: WK.canvas, color: WK.muted }}>
                      还有 {row.boundCodes.length - 4} 个
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
            <ChevronRight size={16} className="shrink-0" style={{ color: WK.subtle }} />
          </button>
        ))}
      </div> : null}
    </div>
  );
}

function ProductBarcodeDetail({ productKey }: { productKey: string }) {
  const utils = trpc.useUtils();
  const products = trpc.wangka.admin.products.useQuery(undefined, { retry: 1 });
  const barcodes = trpc.wangka.admin.barcodes.useQuery(undefined, { retry: 1 });
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [scanSku, setScanSku] = useState<{ id: string; name: string } | null>(null);

  const saveBarcode = trpc.wangka.admin.saveBarcode.useMutation({
    onSuccess: (_data, variables) => {
      toast.success("条形码已绑定");
      setDrafts((current) => ({ ...current, [variables.skuId]: "" }));
      utils.wangka.admin.barcodes.invalidate();
    },
    onError: (error) => toast.error(error.message || "绑定失败"),
  });
  const deleteBarcode = trpc.wangka.admin.deleteBarcode.useMutation({
    onSuccess: () => {
      toast.success("已删除");
      utils.wangka.admin.barcodes.invalidate();
    },
    onError: (error) => toast.error(error.message || "删除失败"),
  });

  const product: any = (products.data || []).find((item: any) => item.key === productKey);
  const barcodeList = barcodes.data || [];
  const codesFor = (skuId: string) => barcodeList.filter((barcode: any) => barcode.productKey === productKey && barcode.skuId === skuId);

  if (products.isLoading && !product) return <Loading text="正在读取商品…" />;
  if (!product) return <EmptyState title="商品不存在" description="这个商品可能已经下架或被删除。" />;

  const skus = [...(product.skus || [])].sort((a: any, b: any) => codesFor(a.id).length - codesFor(b.id).length);
  const totalBound = skus.reduce((sum: number, sku: any) => sum + codesFor(sku.id).length, 0);

  return (
    <div className="space-y-3">
      <section className="rounded-[22px] p-3.5" style={{ background: WK.paper }}>
        <div className="flex gap-3">
          <img src={product.image} alt={product.title} className="h-16 w-16 shrink-0 rounded-xl object-cover" />
          <div className="min-w-0 flex-1">
            <div className="text-[9px] font-semibold" style={{ color: WK.primary }}>{product.brand}</div>
            <div className="mt-0.5 line-clamp-2 text-[13px] font-bold leading-5" style={{ color: WK.ink }}>{product.title}</div>
            <div className="mt-1 text-[10px]" style={{ color: WK.muted }}>已绑定 {totalBound} 个条码 · {skus.length} 个规格</div>
          </div>
        </div>
      </section>

      {skus.map((sku: any) => {
        const codes = codesFor(sku.id);
        const draft = drafts[sku.id] ?? "";
        return (
          <section key={sku.id} className="rounded-[20px] p-3" style={{ background: WK.paper }}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-[12px] font-semibold" style={{ color: WK.text }}>{sku.name}</div>
                <div className="mt-0.5 text-[9px]" style={{ color: WK.muted }}>{money(sku.priceCny)} · 库存 {sku.stockQty}</div>
              </div>
              <span className="shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold" style={{ background: codes.length ? WK.successSoft : WK.primarySoft, color: codes.length ? WK.success : WK.primary }}>
                {codes.length ? `已绑定 ${codes.length}` : "未绑定"}
              </span>
            </div>

            {codes.length ? (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {codes.map((barcode: any) => (
                  <span key={barcode.id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-white px-2 py-1 text-[10px]" style={{ border: `1px solid ${WK.line}`, color: WK.text }}>
                    <span className="break-all">{barcode.code}</span>
                    <button type="button" onClick={() => { if (window.confirm(`删除 ${barcode.code}？`)) deleteBarcode.mutate({ id: barcode.id }); }} aria-label="删除条码" style={{ color: WK.danger }}><X size={10} /></button>
                  </span>
                ))}
              </div>
            ) : (
              <div className="mt-2 flex items-center gap-1 text-[9px]" style={{ color: WK.warning }}><AlertCircle size={11} />还没有绑定条形码</div>
            )}

            <div className="mt-2 flex items-center gap-1.5">
              <input
                style={{ ...inputStyle, flex: 1, minWidth: 0, height: 40 }}
                value={draft}
                onChange={(event) => setDrafts((current) => ({ ...current, [sku.id]: event.target.value }))}
                placeholder="扫码或输入厂家条形码"
              />
              <button type="button" onClick={() => setScanSku({ id: sku.id, name: sku.name })} className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: WK.primarySoft, color: WK.primary }} aria-label="扫描商品条形码"><ScanLine size={16} /></button>
            </div>
            <Button
              className="mt-2 w-full"
              loading={saveBarcode.isPending && saveBarcode.variables?.skuId === sku.id}
              onClick={() => {
                const code = draft.trim();
                if (code.length < 3) return toast.error("条形码至少 3 位");
                if (code.startsWith("WANGKA|")) return toast.error("这是系统商品二维码，请扫描包装上的厂家条形码");
                saveBarcode.mutate({ productKey, skuId: sku.id, code, note: "旺咔商品管理绑定" });
              }}
            >
              <CheckCircle2 size={14} />绑定到 {sku.name}
            </Button>
          </section>
        );
      })}

      {scanSku ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 sm:items-center" onClick={() => setScanSku(null)}>
          <div className="w-full max-w-sm rounded-[26px] bg-white p-4" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[13px] font-bold" style={{ color: WK.ink }}>扫描商品条形码</div>
                <div className="mt-0.5 truncate text-[10px]" style={{ color: WK.muted }}>{product.title} · {scanSku.name}</div>
              </div>
              <button type="button" onClick={() => setScanSku(null)} className="grid h-8 w-8 shrink-0 place-items-center rounded-full" style={{ background: WK.canvas, color: WK.muted }} aria-label="关闭扫码"><X size={15} /></button>
            </div>
            <div className="mt-3">
              <WangkaScanner onDetected={(raw) => {
                if (!scanSku) return;
                const value = raw.trim();
                if (!value) return;
                setDrafts((current) => ({ ...current, [scanSku.id]: value }));
                setScanSku(null);
                toast.success("已识别，确认后点击绑定");
              }} />
            </div>
            <p className="mt-2 text-[10px] leading-4" style={{ color: WK.subtle }}>识别后自动填入，可修改或重新扫描，确认无误后点“绑定”。</p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
