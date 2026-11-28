import { useState } from "react";
import { Link } from "wouter";
import { Search, ArrowLeft } from "lucide-react";
import { mtrpc } from "./mibanTrpc";
import { MibanSubscriptionD38 } from "./MibanSubscription-d38";
import { MibanNewMessagesD38 } from "./MibanNewMessages-d38";
import { MibanOwnSubscriptionsD38 } from "./MibanOwnSubscriptions-d38";
import { MIBAN_D38_SORTS, type MibanD38SearchResult } from "../../../../shared/miban-architecture-d38-discovery";

export default function MibanDiscoveryD38() {
  const [draft, setDraft] = useState("");
  const [keyword, setKeyword] = useState("");
  const [sort, setSort] = useState<keyof typeof MIBAN_D38_SORTS>("catalog");
  const query = mtrpc.mibanDiscoveryD38.search.useQuery({ channelId: "miban-limited", keyword, sort }, { retry: false, refetchOnWindowFocus: true });
  const auth = mtrpc.auth.me.useQuery(undefined, { retry: false });
  const data: MibanD38SearchResult | undefined = query.data;
  return <main className="mx-auto max-w-[480px] px-4 pb-6 text-gray-800">
    <header className="flex min-h-12 items-center justify-between gap-3">
      <Link href="/p/proj_hzxm2t/limited" className="inline-flex min-h-11 items-center gap-1 text-sm text-orange-700 focus-visible:outline"><ArrowLeft size={16} />返回精选</Link>
      <h1 className="text-base font-semibold">选品搜索</h1>
    </header>
    <form className="flex gap-2" onSubmit={event => { event.preventDefault(); setKeyword(draft.trim()); }}>
      <label className="min-w-0 flex-1"><span className="sr-only">商品名称、品牌或类别</span>
        <input value={draft} maxLength={80} onChange={event => setDraft(event.target.value)} placeholder="名称、品牌或类别" className="min-h-11 w-full rounded-md border bg-white px-3 text-sm focus-visible:outline" />
      </label>
      <button type="submit" aria-label="搜索商品" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md bg-orange-600 text-white focus-visible:outline"><Search size={18} /></button>
    </form>
    <label className="mt-2 flex items-center justify-between gap-2 text-xs text-gray-600">排序
      <select value={sort} onChange={event => setSort(event.target.value as keyof typeof MIBAN_D38_SORTS)} className="min-h-11 min-w-0 rounded-md border bg-white px-2">
        {Object.entries(MIBAN_D38_SORTS).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
      </select>
    </label>
    <div aria-live="polite" className="mt-3 text-xs leading-5 text-gray-500">
      {query.isPending || query.isFetching ? <p role="status">正在读取公开商品目录…</p> : query.isError ? <div role="alert"><p>商品目录读取失败，不能据此判断没有商品。</p><button type="button" onClick={() => void query.refetch()} className="min-h-11 text-orange-700">重新读取</button></div> : data ? <><p>{data.sortExplanation}</p><p>{data.result === "empty" ? "没有匹配的公开商品，请调整关键词。" : `找到 ${data.total} 款公开商品；购买条件以详情页实时核验为准。`}</p></> : <p>商品结果暂不可用。</p>}
    </div>
    <MibanNewMessagesD38 actorId={auth.isError || auth.isFetching ? null : auth.data?.id ?? null} />
    <MibanOwnSubscriptionsD38 actorId={auth.isError || auth.isFetching ? null : auth.data?.id ?? null} />
    {!query.isError && !query.isFetching && data?.products.map(product => <article key={product.key} className="mt-3 rounded-xl border border-orange-100 bg-white p-3">
      <Link href={`/p/proj_hzxm2t/limited/${product.key}`} className="block min-h-11 focus-visible:outline">
        <h2 className="text-sm font-semibold">{product.card.title}</h2><p className="mt-1 text-xs text-gray-500">{product.brand} · {product.category}</p>
        <p className="mt-1 text-xs text-orange-700">{product.status === "draft" ? "资料预览，未开放购买" : product.status === "off_sale" ? "当前已下架" : "查看详情与当前可卖规格"}</p>
      </Link>
      <MibanSubscriptionD38 productKey={product.key} actorId={auth.isError || auth.isFetching ? null : auth.data?.id ?? null} />
    </article>)}
  </main>;
}
