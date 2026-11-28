import { useRef, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useLimitedProductCart } from "./LimitedProductCart";
import { mtrpc } from "./mibanTrpc";
import type { MibanD39ReorderDraft } from "@shared/miban-architecture-d39-reorder";

function specification(value: string | null) {
  if (!value) return "待核对";
  try { const [name, unit, content, count, fruit] = JSON.parse(value); return `${name} · ${content} · 每份${count}${unit}${fruit ? ` · ${fruit}颗` : ""}`; }
  catch { return "待核对"; }
}
export function MibanD39ReorderButton({ orderIds, className }: { orderIds: string[]; className?: string }) {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [importing, setImporting] = useState(false);
  const busy = useRef(false);
  const cart = useLimitedProductCart();
  const query = mtrpc.mibanReorder.draft.useQuery({ orderIds }, { enabled: open, retry: false, refetchOnWindowFocus: true });
  const draft = query.data as MibanD39ReorderDraft | undefined;
  const blocked = !draft || query.isFetching || query.isError || draft.lines.some(line => line.state !== "ready");
  async function confirm() {
    if (busy.current || blocked || !acknowledged || !draft || !user) return;
    busy.current = true; setImporting(true);
    const ownerId = String(user.id);
    try {
      // Re-read only. If current stock, price, spec, seller or ownership changed, require another review.
      const refreshed = await query.refetch();
      if (refreshed.error || !refreshed.data) throw new Error("复购核验失败，请稍后重试");
      const next = refreshed.data as MibanD39ReorderDraft;
      if (JSON.stringify(next.lines) !== JSON.stringify(draft.lines)) {
        setAcknowledged(false); toast.error("现价、库存或规格已变化，请重新复核"); return;
      }
      // Context method also checks the latest logged-in owner, exact current catalog and whole quantity.
      if (!cart.replaceWithD39Draft(next, ownerId)) return;
      setOpen(false); setAcknowledged(false);
      toast.success("复购草稿已放入购物车，尚未付款；请重新选择地址并确认支付");
    } catch (error) { toast.error(error instanceof Error ? error.message : "草稿导入失败"); }
    finally { busy.current = false; setImporting(false); }
  }
  return <>
    <button type="button" data-card-export-hide="true" className={className} onClick={() => { setAcknowledged(false); setOpen(true); }}>再来一单</button>
    <Dialog open={open} onOpenChange={value => { if (!importing) { setOpen(value); setAcknowledged(false); } }}>
      <DialogContent className="max-h-[90dvh] w-[calc(100%-2rem)] max-w-[440px] overflow-y-auto">
        <DialogHeader><DialogTitle>复购草稿复核</DialogTitle><DialogDescription>仅重建商品、SKU和数量，不沿用旧地址或支付报价。不同卖家仍分别生成订单。</DialogDescription></DialogHeader>
        {query.isFetching && <p role="status">正在读取现价、库存与规格…</p>}
        {query.isError && <p role="alert">复购资料读取失败，不会加入购物车。<button type="button" className="min-h-11 underline" onClick={() => query.refetch()}>重试</button></p>}
        {draft?.lines.map((line, index) => <section key={`${line.sourceOrderId}-${index}`} className="rounded-xl border p-3 text-sm">
          <h3 className="font-semibold">{line.productName} · {line.skuName}</h3>
          <p>原数量：{line.quantity ?? "待核对"}；现单价：¥{line.currentPriceCny ?? "待核对"}</p>
          <p>原规格：{specification(line.previousSpecification)}</p><p>现规格：{specification(line.currentSpecification)}</p>
          <p>当前卖家：{line.sellerName ?? "待核验"}</p>
          <ul>{line.notices.map((notice, n) => <li key={n} className="mt-1 text-amber-800">{notice}</li>)}</ul>
          {line.state === "reselect" && <a className="inline-flex min-h-11 items-center underline" href={line.notices.some(notice => notice.includes("DIY")) ? "/p/proj_hzxm2t/diy" : "/p/proj_hzxm2t/limited"}>必须重新选择商品、规格和数量</a>}
        </section>)}
        <label className="flex min-h-11 items-start gap-2 text-sm"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} disabled={blocked || importing} />
          我已逐项核对；替换当前未提交购物车，稍后重新选址和确认付款。本操作不预留库存、不再次付款。</label>
        <button type="button" className="min-h-11 rounded-xl bg-emerald-600 px-4 text-white disabled:opacity-50" disabled={blocked || !acknowledged || importing} onClick={confirm}>{importing ? "重新核验中…" : "仅放入购物车草稿"}</button>
      </DialogContent>
    </Dialog>
  </>;
}
