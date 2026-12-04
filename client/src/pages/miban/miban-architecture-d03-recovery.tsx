import { useEffect, useMemo, useRef, useState } from "react";
import { mtrpc } from "./mibanTrpc";
import { createD03ClientStore, type D03Attempt, type D03ClientKind } from "./miban-architecture-d03-client";

export function useD03PaymentRecovery(owner: number | undefined, kind: D03ClientKind) {
  const currentOwner = useRef(owner);
  currentOwner.current = owner;
  const holder = useMemo(() => {
    try {
      const store = owner ? createD03ClientStore(window.localStorage, String(owner), () => crypto.randomUUID()) : null;
      return { store, initial: store?.reserve(kind) ?? null, error: "" };
    } catch (error) { return { store: null, initial: null, error: error instanceof Error ? error.message : "原付款恢复记录不可读取" }; }
  }, [owner]);
  const store = holder.store;
  const [snapshot, setSnapshot] = useState<{ owner: number | undefined; attempt: D03Attempt | null }>({ owner, attempt: holder.initial });
  const attempt = snapshot.owner === owner ? snapshot.attempt : holder.initial;
  const setAttempt = (value: D03Attempt | null) => setSnapshot({ owner, attempt: value });
  const [storageError, setStorageError] = useState("");
  const activeSubmit = useRef(false);
  useEffect(() => {
    try { setAttempt(holder.initial); setStorageError(holder.error); }
    catch (error) { setStorageError(error instanceof Error ? error.message : "原付款恢复记录不可读取"); }
  }, [holder]);
  useEffect(() => {
    const refresh = () => { try { setAttempt(store?.read() ?? null); } catch { setStorageError("原付款恢复记录异常，请平台核对"); } };
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [store]);
  const requireStore = () => { if (currentOwner.current !== owner) throw new Error("本人账户已变动，请按当前账户查询原请求"); if (!store || storageError) throw new Error(storageError || "请先登录本人账户"); return store; };
  return {
    attempt, storageError, activeSubmit: activeSubmit.current,
    // 关闭后 attempt 会变为 null；不能再用 holder.initial 回退，否则提示永远关不掉。
    blocked: !!holder.error || !!storageError || !!attempt && ["submitted", "unconfirmed", "rolled_back"].includes(attempt.phase),
    draft(kind: D03ClientKind, intent: unknown) { const a = requireStore().draft(kind, intent); setAttempt(a); return a; },
    submit(requestId: string, input: Record<string, unknown>) { activeSubmit.current = true; const a = requireStore().submit(requestId, input); setAttempt(a); },
    failed(error: { message?: string }) { activeSubmit.current = false; const a = requireStore().failed(error.message ?? "结果未知"); setAttempt(a); },
    confirmed(receipt: any) { if (receipt?.ownerUserId !== String(owner)) throw new Error("本人付款回执归属不符，未清除原恢复记录"); activeSubmit.current = false; const a = requireStore().confirmed(receipt); setAttempt(a); },
    restore(result: any) { if (result?.status === "confirmed") { if (result.receipt?.ownerUserId !== String(owner)) throw new Error("本人结果归属不符"); activeSubmit.current = false; } const a = requireStore().restore(result); setAttempt(a); return a; },
    retry() { activeSubmit.current = true; const payload = requireStore().retry(); setAttempt(requireStore().read()); return payload; },
    discard() { activeSubmit.current = false; requireStore().discard(); setAttempt(null); },
  };
}
export function D03PaymentRecoveryPanel({ recovery, onConfirmed, onRetry, kind, retryDisabledReason }: {
  recovery: ReturnType<typeof useD03PaymentRecovery>;
  onConfirmed: (receipt: any, kind: D03ClientKind) => void;
  onRetry: (payload: Record<string, unknown>, kind: D03ClientKind) => void;
  kind?: D03ClientKind | "detail";
  retryDisabledReason?: string;
}) {
  const utils = mtrpc.useUtils();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [canDismiss, setCanDismiss] = useState(false);
  const attempt = recovery.attempt;
  const correctEntry = !kind || (kind === "detail" ? attempt?.kind !== "cart" : attempt?.kind === kind);
  const autoQueried = useRef<string | null>(null);
  useEffect(() => {
    // 只核对“已提交/结果未知”的记录；草稿是本页正在准备的付款，不能查询后丢弃。
    // activeSubmit 表示本标签页正在提交，避免在准入记录落库前误判“无记录”而清掉付款。
    if (!attempt || !["submitted", "unconfirmed"].includes(attempt.phase)) return;
    if (recovery.activeSubmit) return;
    if (autoQueried.current === attempt.requestId) return;
    autoQueried.current = attempt.requestId;
    let alive = true;
    (async () => {
      try {
        const result = await utils.limitedProduct.paymentResult.fetch({ requestId: attempt.requestId }, { staleTime: 0, retry: false });
        if (!alive) return;
        if (result.status === "unconfirmed" && result.canDismiss === true) {
          // 服务端确认无准入记录、无订单、无扣款：自动清除本地恢复记录，避免提示无法关闭。
          recovery.discard();
          return;
        }
        const a = recovery.restore(result);
        if (a.phase === "confirmed") {
          if (correctEntry) onConfirmed(a.receipt, a.kind);
          else setMessage("原请求已确认，请回原购物车或商品付款页查看回执，切勿重付。");
        } else {
          setCanDismiss(false);
          setMessage("尚未确认，不等于确定失败。请保留原请求号，联系米伴核对；不能换号再次付款。");
        }
      } catch {
        // 查询失败时保留“查询原付款结果”按钮，由用户手动重试。
      }
    })();
    return () => { alive = false; };
  }, [attempt?.requestId, attempt?.phase]);
  if (!recovery.blocked && attempt?.phase !== "confirmed") return null;
  if (attempt?.phase === "confirmed") return <section className="mx-auto w-full max-w-[480px] rounded-xl border border-orange-200 p-3 text-xs text-orange-900">
    <p className="break-all">原请求已确认：{attempt.requestId}。可查看全部原回执，勿再次付款。</p>
    {correctEntry && <button type="button" className="mt-2 min-h-10 rounded-lg border border-orange-300 px-3" onClick={() => onConfirmed(attempt.receipt, attempt.kind)}>查看原付款回执</button>}
  </section>;
  const query = async () => {
    if (!attempt || busy) return;
    setBusy(true);
    try {
      const result = await utils.limitedProduct.paymentResult.fetch({ requestId: attempt.requestId }, { staleTime: 0, retry: false });
      const a = recovery.restore(result);
      if (a.phase === "confirmed") {
        if (correctEntry) onConfirmed(a.receipt, a.kind);
        else setMessage("原请求已确认，请回原购物车或商品付款页查看回执，切勿重付。");
      }
      else {
        setCanDismiss(result.status === "unconfirmed" && result.canDismiss === true);
        setMessage("尚未确认，不等于确定失败。请保留原请求号，联系米伴核对；不能换号再次付款。");
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "查询不可用，未确认付款结果"); }
    finally { setBusy(false); }
  };
  return <section className="mx-auto w-full max-w-[480px] rounded-xl border border-orange-200 bg-orange-50 p-3 text-xs text-orange-900" role="status">
    <p>{recovery.storageError || "原付款结果待恢复，已暂停新付款。"}</p>
    {attempt && <p className="mt-1 break-all">原请求号：{attempt.requestId}</p>}
    <p className="mt-1">{message || "只查询原结果；响应丢失不能更换请求号。"}</p>
    <button type="button" disabled={busy || !attempt} className="mt-2 min-h-10 rounded-lg border border-orange-300 px-3" onClick={query}>查询原付款结果</button>
    {canDismiss && attempt && <button type="button" disabled={busy} className="ml-2 mt-2 min-h-10 rounded-lg border border-orange-300 px-3" onClick={() => {
      try { recovery.discard(); setCanDismiss(false); setMessage("已关闭提示；原请求没有准入记录，未生成订单、未扣款。"); }
      catch (error) { setMessage(error instanceof Error ? error.message : "关闭提示失败"); }
    }}>确认未扣款，关闭提示</button>}
    {canDismiss && <p className="mt-2">仅在钱包未扣款、未生成订单时关闭；如原付款实际成功，仍可在52号账本或我的订单查回。</p>}
    {attempt?.phase === "rolled_back" && correctEntry && <button type="button" disabled={busy || !!retryDisabledReason} title={retryDisabledReason} className="ml-2 min-h-10 rounded-lg border border-orange-300 px-3" onClick={() => {
      try { onRetry(recovery.retry(), attempt.kind); } catch (error) { setMessage(error instanceof Error ? error.message : "重做已停止"); }
    }}>已确认回滚：原号原参数重做</button>}
    {retryDisabledReason && <p className="mt-2">{retryDisabledReason}</p>}
  </section>;
}
