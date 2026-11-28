import { useState } from "react";
import { mtrpc } from "./mibanTrpc";
import { MIBAN_D38_SUBSCRIPTION_EXPLANATION, type MibanD38SubscriptionState } from "../../../../shared/miban-architecture-d38-discovery";
export function MibanSubscriptionD38(props: { productKey: string; actorId: number | null }) {
  if (!props.actorId) return <p className="mt-2 text-xs text-gray-500">登录本人账户后可主动订阅商家上新。</p>;
  return <Subscription key={`${props.actorId}:${props.productKey}`} {...props} />;
}
function Subscription({ productKey }: { productKey: string; actorId: number | null }) {
  const target = { channelId: "miban-limited", productKey };
  const query = mtrpc.mibanDiscoveryD38.subscription.useQuery(target, { retry: false, refetchOnWindowFocus: true });
  const mutation = mtrpc.mibanDiscoveryD38.setSubscription.useMutation();
  const utils = mtrpc.useUtils();
  const [attempt, setAttempt] = useState<null | { channelId: string; productKey: string; requestId: string; subscribed: boolean }>(null);
  const [message, setMessage] = useState("");
  const [checking, setChecking] = useState(false);
  const state: MibanD38SubscriptionState | undefined = query.data;
  async function toggle() {
    if (!state || query.isError || query.isFetching || mutation.isPending || attempt) return;
    const input = { ...target, subscribed: !state.subscribed, requestId: crypto.randomUUID() };
    setAttempt(input); setMessage("");
    try {
      await mutation.mutateAsync(input);
      setAttempt(null); await query.refetch();
      setMessage(input.subscribed ? "已保存本人商家上新订阅。" : "已退订，不再接收该商家上新消息。");
    } catch { setMessage("保存结果未确认，先按原请求查询，不会换号自动重试。"); }
  }
  async function checkOriginal() {
    if (!attempt || checking) return;
    setChecking(true);
    try {
      const found = await utils.mibanDiscoveryD38.requestResult.fetch(attempt, { staleTime: 0 });
      if (found.status === "recorded") { setAttempt(null); await query.refetch(); setMessage("已找回原请求保存回执，请核对当前订阅状态。"); }
      else setMessage("尚未找到原请求回执，不代表已确认失败；请保留原请求编号交平台核对。");
    } catch { setMessage("原请求核对失败，请稍后仅查询，不要重复保存。"); }
    finally { setChecking(false); }
  }
  return <div className="mt-2 border-t border-gray-100 pt-2 text-xs leading-5">
    <p className="text-gray-500">{MIBAN_D38_SUBSCRIPTION_EXPLANATION}</p>
    {query.isPending ? <p role="status">正在读取本人订阅…</p> : query.isError ? <div role="alert"><p>订阅或商家归属暂不可读取，并非未订阅。</p><button type="button" onClick={() => void query.refetch()} className="min-h-11 text-orange-700">重新读取</button></div> : state ? <><p>商家：{state.supplierName}</p><button type="button" aria-pressed={state.subscribed} disabled={query.isFetching || mutation.isPending || !!attempt} onClick={() => void toggle()} className="min-h-11 rounded-md px-2 text-orange-700 disabled:opacity-50 focus-visible:outline">{mutation.isPending ? "保存中…" : state.subscribed ? "退订该商家上新" : "订阅该商家上新"}</button></> : null}
    {!!attempt && <p>原请求：<span className="break-all">{attempt.requestId}</span> <button type="button" disabled={checking} onClick={() => void checkOriginal()} className="min-h-11 text-orange-700">查询原请求</button></p>}
    {!!message && <p role="status">{message}</p>}
  </div>;
}
