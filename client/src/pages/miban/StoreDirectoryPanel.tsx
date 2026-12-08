import { useMemo, useState } from "react";
import { Loader2, Package, Plus, ReceiptText, Store, Users, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { mtrpc } from "./mibanTrpc";

type StoreRow = {
  id: number;
  storeKey: string;
  name: string;
  orderPrefix: string;
  active: boolean;
  ownerUserId: number | null;
  ownerName: string;
  orderCount: number;
};

const inputClass =
  "w-full min-h-11 min-w-0 rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-[16px] outline-none focus:border-orange-400 disabled:opacity-50";
const buttonClass =
  "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#FF6900] px-4 py-2 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50";
const STORE_LOGOS: Record<string, string> = {
  miban: "/icons/versions/miban-96.webp",
  wangka: "/icons/versions/wangka-96.webp",
};

export default function StoreDirectoryPanel({ onOpenOrders }: { onOpenOrders: (storeKey: string) => void }) {
  const storesQuery = mtrpc.commerce.stores.useQuery(undefined, { retry: 1 });
  const catalog = trpc.supplier.adminCatalog.useQuery(undefined, { retry: false });
  const wangkaProducts = trpc.wangka.admin.products.useQuery(undefined, { retry: false });
  const wangkaMembers = trpc.wangka.admin.members.useQuery(undefined, { retry: false });
  const me = trpc.auth.me.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [storeKey, setStoreKey] = useState("");
  const [error, setError] = useState("");
  const createStore = mtrpc.commerce.createStore.useMutation({
    onSuccess: async () => {
      await storesQuery.refetch();
      setAdding(false);
      setName("");
      setStoreKey("");
      setError("");
      toast.success("门店已创建");
    },
    onError: (mutationError) => setError(mutationError.message),
  });

  const stores = (Array.isArray(storesQuery.data) ? storesQuery.data : []) as StoreRow[];
  const mibanProductCount = catalog.data?.products.length ?? 0;
  const wangkaProductCount = useMemo(() => {
    if (Array.isArray(wangkaProducts.data)) return wangkaProducts.data.length;
    return (catalog.data?.products ?? []).filter(product => product.seriesKey === "wangka").length;
  }, [wangkaProducts.data, catalog.data?.products]);
  const wangkaAdmins = useMemo(
    () => (Array.isArray(wangkaMembers.data) ? wangkaMembers.data : [])
      .filter(member => member.role === "admin" && member.name)
      .map(member => String(member.name)),
    [wangkaMembers.data]
  );

  function productCount(key: string) {
    if (key === "miban") return Math.max(0, mibanProductCount - wangkaProductCount);
    if (key === "wangka") return wangkaProductCount;
    return 0;
  }

  function adminLabel(store: StoreRow) {
    if (store.ownerName) return store.ownerName;
    if (store.storeKey === "miban") return me.data?.name ?? "胡大叔";
    if (store.storeKey === "wangka") return wangkaAdmins.length ? wangkaAdmins.join("、") : "胡大叔、四叶草";
    return "待设置";
  }

  function submit() {
    const normalizedKey = storeKey.trim().toLowerCase();
    if (!name.trim()) return setError("请填写门店名称。");
    if (!/^[a-z0-9][a-z0-9-]{2,31}$/.test(normalizedKey)) return setError("门店标识需为 3-32 位小写字母、数字或短横线。");
    setError("");
    createStore.mutate({
      storeKey: normalizedKey,
      name: name.trim(),
      ownerUserId: me.data?.id,
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-bold text-gray-800">
            <Store className="h-5 w-5 text-[#FF6900]" />
            门店资料
          </h2>
          <p className="mt-1 text-[11px] leading-5 text-gray-400">
            与门店订单使用同一套门店档案；一个门店对应一个统一订单门店。
          </p>
        </div>
        <button type="button" className={`${buttonClass} shrink-0 whitespace-nowrap px-3`} onClick={() => { setAdding(true); setError(""); }}>
          <Plus className="h-4 w-4" />
          新增门店
        </button>
      </div>

      {storesQuery.isLoading ? (
        <div className="rounded-2xl border border-gray-100 bg-white p-6 text-center text-sm text-gray-400">
          <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin" />
          正在读取门店…
        </div>
      ) : storesQuery.error ? (
        <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
          门店读取失败：{storesQuery.error.message}
          <button type="button" className="mt-2 block font-semibold" onClick={() => void storesQuery.refetch()}>重试</button>
        </div>
      ) : stores.length === 0 ? (
        <div className="rounded-2xl border border-gray-100 bg-white p-6 text-center">
          <Store className="mx-auto mb-2 h-8 w-8 text-gray-300" />
          <p className="text-sm text-gray-500">尚未设置门店，点击“新增门店”开始配置。</p>
        </div>
      ) : (
        stores.map(store => (
          <article key={store.id} className="rounded-2xl border border-gray-100 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {STORE_LOGOS[store.storeKey] ? (
                  <img
                    src={STORE_LOGOS[store.storeKey]}
                    alt={`${store.name} Logo`}
                    className="h-11 w-11 shrink-0 rounded-xl border border-black/5 bg-white object-cover"
                    loading="lazy"
                    decoding="async"
                  />
                ) : (
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-[#FF6900]">
                    <Store className="h-5 w-5" />
                  </span>
                )}
                <div className="min-w-0">
                  <h3 className="truncate text-[15px] font-bold text-gray-800">{store.name}</h3>
                  <p className="mt-0.5 text-[11px] text-gray-400">门店标识 {store.storeKey} · 单号前缀 {store.orderPrefix}</p>
                </div>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold ${store.active ? "bg-emerald-50 text-emerald-700" : "bg-gray-100 text-gray-500"}`}>
                {store.active ? "营业中" : "已停用"}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-xl bg-gray-50 px-3 py-2.5">
                <p className="flex items-center gap-1 text-[10px] text-gray-400"><Users className="h-3 w-3" />管理员</p>
                <p className="mt-1 truncate text-[12px] font-semibold text-gray-700">{adminLabel(store)}</p>
              </div>
              <div className="rounded-xl bg-gray-50 px-3 py-2.5">
                <p className="flex items-center gap-1 text-[10px] text-gray-400"><Package className="h-3 w-3" />商品</p>
                <p className="mt-1 text-[12px] font-semibold text-gray-700">{productCount(store.storeKey)} 个</p>
              </div>
              <div className="rounded-xl bg-gray-50 px-3 py-2.5">
                <p className="flex items-center gap-1 text-[10px] text-gray-400"><ReceiptText className="h-3 w-3" />订单</p>
                <p className="mt-1 text-[12px] font-semibold text-gray-700">{store.orderCount} 笔</p>
              </div>
              <button type="button" onClick={() => onOpenOrders(store.storeKey)} className="rounded-xl bg-orange-50 px-3 py-2.5 text-left text-[12px] font-semibold text-orange-700 active:scale-[0.99]">
                查看门店订单
              </button>
            </div>
          </article>
        ))
      )}

      {adding && (
        <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/40 p-4 sm:items-center">
          <div className="w-full max-w-[420px] rounded-2xl bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-gray-800">新增门店</h3>
                <p className="mt-1 text-[11px] text-gray-400">门店会同步出现在门店订单的门店筛选中。</p>
              </div>
              <button type="button" aria-label="关闭新增门店" onClick={() => setAdding(false)} className="flex h-9 w-9 items-center justify-center rounded-xl bg-gray-100 text-gray-500">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-semibold text-gray-600">
                门店名称
                <input className={`${inputClass} mt-1`} value={name} onChange={event => setName(event.target.value)} placeholder="例如：米伴精选" />
              </label>
              <label className="block text-xs font-semibold text-gray-600">
                门店标识
                <input className={`${inputClass} mt-1`} value={storeKey} onChange={event => setStoreKey(event.target.value)} placeholder="例如：miban-store" autoCapitalize="none" />
              </label>
              <div className="rounded-xl bg-gray-50 px-3 py-2.5 text-xs text-gray-500">
                管理员：<span className="font-semibold text-gray-700">{me.data?.name ?? "胡大叔"}</span>
              </div>
              {error && <p role="alert" className="text-xs text-red-600">{error}</p>}
            </div>
            <div className="mt-4 flex gap-2">
              <button type="button" className="min-h-11 flex-1 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600" onClick={() => setAdding(false)}>取消</button>
              <button type="button" className={`${buttonClass} flex-1`} disabled={createStore.isPending} onClick={submit}>
                {createStore.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                创建门店
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
