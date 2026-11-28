import { useSearch, Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { d13SupplierId } from "@shared/miban-architecture-d13";
import { useState } from "react";
export default function MibanArchitectureD13PublicNotices() {
  const search = useSearch(), [page, setPage] = useState(1);
  const supplierId = new URLSearchParams(search).get("supplierId") ?? "";
  const valid = d13SupplierId.safeParse(supplierId).success;
  const query = trpc.mibanD13Supervision.publicNotices.useQuery({ supplierId, page }, { enabled: valid, retry: false, refetchOnWindowFocus: true });
  return <main className="mx-auto max-w-[480px] space-y-4 px-4 pb-20 pt-4 text-gray-800">
    <Link href="/p/proj_hzxm2t" className="inline-flex min-h-11 items-center text-sm text-orange-600">返回米伴</Link>
    <h1 className="text-lg font-semibold">商家监督公示</h1><p className="text-xs leading-6 text-gray-500">仅展示平台另行登记的公众正文，不公开证照材料、内部案件、申诉附件及人员信息。公示不代表系统自动判定违法或执行罚款。</p>
    {!valid ? <p role="alert">请从明确商家的公示链接进入。</p> : query.error ? <p role="alert">公示读取失败，待平台核对：{query.error.message}</p> : query.isFetching || !query.isSuccess ? <p role="status">读取真实公示…</p> : <>
      {query.data.items.length === 0 && <p className="text-xs">当前页无已登记公示。无公示不等于没有内部案件或已证明合规。</p>}
      {query.data.items.map(x => <article key={x.caseId} className="space-y-2 rounded-2xl border border-gray-100 bg-white p-4"><p className="whitespace-pre-wrap break-words text-sm leading-7">{x.text}</p><p className="break-all text-xs text-gray-500">案件：{x.caseId} · 状态：{x.status}<br />登记公示时间：{new Date(x.publishedAtMs).toLocaleString("zh-CN")}</p></article>)}
      <div className="flex gap-3"><button className="min-h-11 text-sm text-orange-600 disabled:opacity-50" disabled={page === 1} onClick={() => setPage(page - 1)}>上一页</button><button className="min-h-11 text-sm text-orange-600 disabled:opacity-50" disabled={query.data.items.length < 20} onClick={() => setPage(page + 1)}>下一页</button></div>
    </>}
  </main>;
}
