import { useCallback, useEffect, useRef, useState } from "react";
import { mtrpc } from "./mibanTrpc";
import { MIBAN_D20_ROUNDING_NOTICE, mibanD20CnyDisplay, mibanD20NeedsReconfirmation, type MibanD20CartAllocationInput, type MibanD20CartAllocationQuote } from "../../../../shared/miban-architecture-d20-cart-allocation";

/** Explicit tRPC reads only; no browser splitting, polling or replacing a held
 * snapshot from query-cache churn. Owner/scope changes immediately hide old data. */
export function useMibanD20CartAllocation(input: MibanD20CartAllocationInput | null, owner: string, enabled: boolean, economicKey: string, cartScope: string) {
  const utils = mtrpc.useUtils();
  const scope = JSON.stringify([owner, cartScope]);
  // Refresh nonces alone do not change the economic confirmation. The final
  // explicit read nevertheless binds the EXACT fresh token pair for submission.
  const inputKey = economicKey;
  const bindingKey = input ? JSON.stringify([input.items, input.benefitsQuoteToken, input.paymentQuoteToken, input.paymentAssets]) : null;
  const binding = useRef({ key: bindingKey, version: 0 });
  if (binding.current.key !== bindingKey) binding.current = { key: bindingKey, version: binding.current.version + 1 };
  const latest = useRef({ scope, inputKey, enabled, bindingKey, bindingVersion: binding.current.version });
  latest.current = { scope, inputKey, enabled, bindingKey, bindingVersion: binding.current.version };
  const held = useRef<{ scope: string; quote: MibanD20CartAllocationQuote } | null>(null);
  const autoRequested = useRef<string | null>(null);
  const request = useRef(0);
  const mounted = useRef(true);
  const [state, setState] = useState<{ scope: string; inputKey: string; quote: MibanD20CartAllocationQuote | null; loading: boolean; error: string | null }>({ scope: "", inputKey: "", quote: null, loading: false, error: null });
  const [notice, setNotice] = useState<string | null>(null);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; request.current++; }; }, []);
  const fetchQuote = useCallback(async (candidate: MibanD20CartAllocationInput, confirm: boolean) => {
    const current = latest.current;
    if (!current.enabled || !owner) return null;
    const serial = ++request.current;
    const displayed = held.current?.scope === current.scope ? held.current.quote : null;
    setState(previous => ({ ...previous, scope: current.scope, inputKey: current.inputKey, quote: displayed, loading: true, error: null }));
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const quote = await Promise.race([
        utils.limitedProduct.cartAllocationQuote.fetch(candidate, { staleTime: 0, retry: false }) as Promise<MibanD20CartAllocationQuote>,
        new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error("子单报价读取超时，未提交订单")), 15_000); }),
      ]);
      if (!mounted.current || serial !== request.current || !latest.current.enabled || latest.current.scope !== current.scope || latest.current.inputKey !== current.inputKey) return null;
      // A nonce disappearing (wallet refresh) or being replaced invalidates this
      // in-flight read even if native amounts/economicKey later return unchanged.
      // The candidate itself may be the freshly prepared wallet which React has
      // not rendered yet (including its busy/null phase): only the EXACT new
      // candidate may be adopted, never a different current signed token pair.
      const candidateKey = JSON.stringify([candidate.items, candidate.benefitsQuoteToken, candidate.paymentQuoteToken, candidate.paymentAssets]);
      const adoptedCandidate = current.bindingKey !== candidateKey && latest.current.bindingKey === candidateKey;
      if (latest.current.bindingVersion !== current.bindingVersion && !adoptedCandidate) throw new Error("付款报价已变化，请重新核验子单报价；未提交订单");
      if (!quote?.cartAllocationQuoteToken || !Array.isArray(quote.groups) || !quote.groups.length || !quote.compositionHash || !Number.isSafeInteger(quote.expiresAtMs) || quote.expiresAtMs <= Date.now()) throw new Error("子单报价无效，请刷新核对");
      held.current = { scope: current.scope, quote };
      setState({ scope: current.scope, inputKey: current.inputKey, quote, loading: false, error: null });
      if (confirm && mibanD20NeedsReconfirmation(displayed, quote)) {
        setNotice("子单金额或原币份额已更新，请核对后再次确认支付");
        return null;
      }
      setNotice(null);
      return quote;
    } catch (error) {
      if (mounted.current && serial === request.current && latest.current.scope === current.scope && latest.current.inputKey === current.inputKey) setState({ scope: current.scope, inputKey: current.inputKey, quote: displayed, loading: false, error: error instanceof Error ? error.message : "子单报价读取失败，未提交订单" });
      return null;
    } finally { if (timeout) clearTimeout(timeout); }
  }, [utils, owner]);
  const fetchRef = useRef(fetchQuote); fetchRef.current = fetchQuote;
  useEffect(() => {
    if (!enabled) { request.current++; autoRequested.current = null; return; }
    if (!enabled || !input || !owner) return;
    const autoKey = JSON.stringify([scope, inputKey]);
    if (autoRequested.current === autoKey) return;
    autoRequested.current = autoKey;
    setNotice(null);
    void fetchRef.current(input, false);
  }, [enabled, inputKey, owner, scope, Boolean(input)]);
  const quote = enabled && state.scope === scope && owner ? state.quote : null;
  // Operation eligibility is not token submission approval. An expired wallet
  // intentionally has no input token, but its known same-economic D20 snapshot
  // may start explicit revalidation; prepareForConfirmation still reads/signs anew.
  const canRevalidate = enabled && !!quote && state.inputKey === inputKey && !state.loading && !state.error;
  const ready = !!input && canRevalidate;
  return {
    quote, ready, canRevalidate, loading: enabled && (!quote || state.loading || state.inputKey !== inputKey), error: state.scope === scope ? state.error : null, notice,
    refresh: () => { if (input && enabled) void fetchRef.current(input, false); },
    prepareForConfirmation: (candidate: MibanD20CartAllocationInput) => fetchRef.current(candidate, true),
  };
}

export function MibanD20CartAllocationDetails({ allocation, accent = "#0D7A3E" }: {
  allocation: Pick<ReturnType<typeof useMibanD20CartAllocation>, "quote" | "loading" | "error" | "notice" | "refresh">;
  accent?: string;
}) {
  return <section aria-label="各子单优惠后金额与原币份额" data-d20-cart-allocation aria-busy={allocation.loading} className="min-w-0 space-y-3 text-[11px] leading-5">
    <h3 className="text-[12px] font-semibold text-gray-800">各子单优惠后金额与原币份额</h3>
    {allocation.quote ? allocation.quote.groups.map(group => <section key={group.checkoutGroupKey} data-d20-group={group.checkoutGroupKey} className="min-w-0 border-t border-gray-100 pt-2">
      <h4 className="break-words font-semibold text-gray-800">{group.groupLabel}</h4>
      <p className="break-all text-gray-400">优惠前小计 ¥{mibanD20CnyDisplay(group.originalCny)}</p>
      <p className="break-all font-semibold tabular-nums" style={{ color: accent }}>优惠后应付 ¥{mibanD20CnyDisplay(group.totalCny)} · 已优惠 ¥{mibanD20CnyDisplay(group.savedCny)}</p>
      <p className="break-all tabular-nums">本单原币：{group.deductions.map(row => `${row.amount} ${row.assetCode}`).join(" + ")}</p>
      <p className="break-all text-gray-500 tabular-nums">人民币参考估值 ¥{group.referenceValueCny}；参考尾差 ¥{group.referenceDifferenceCny}</p>
      <details className="min-w-0 text-gray-500"><summary className="cursor-pointer">查看商品行原币组成</summary>
        {group.lines.map(line => <div key={line.lineKey} data-d20-line={line.lineKey} className="min-w-0 py-1">
          <p className="break-words">{line.productName} · {line.skuName} ×{line.quantity}</p>
          <p className="break-all tabular-nums">优惠前 ¥{mibanD20CnyDisplay(line.originalCny)}；优惠后 ¥{mibanD20CnyDisplay(line.totalCny)}</p>
          <p className="break-all tabular-nums">{line.assets.map(row => `${row.amount} ${row.assetCode}`).join(" + ")}</p>
        </div>)}
      </details>
    </section>) : <p className="text-gray-500">子单优惠后金额与原币份额待核验，暂无可靠报价，不以零金额代替。</p>}
    <p role={allocation.error ? "alert" : "status"} aria-live="polite" className="min-h-5 break-words text-gray-500">{allocation.error ?? allocation.notice ?? (allocation.loading ? "正在核验各子单报价，保留原快照，暂不可付款" : allocation.quote ? "服务端子单快照已固定，确认付款前再次核验" : "等待真实服务端子单报价，暂不可付款")}</p>
    {allocation.error && <button type="button" onClick={allocation.refresh} className="font-semibold underline" style={{ color: accent }}>重新核验子单报价</button>}
    <p className="break-words text-gray-400">{MIBAN_D20_ROUNDING_NOTICE}</p>
  </section>;
}
