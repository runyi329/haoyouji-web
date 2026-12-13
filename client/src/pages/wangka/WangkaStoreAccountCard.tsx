import { useEffect, useRef, useState } from "react";
import { Wallet, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { WK, money } from "./wangka-theme";

export const STORE_ACCOUNT_EVENT_LABEL: Record<string, string> = {
  order_settlement: "订单结算",
  commission: "分销佣金",
  commission_clawback: "分销让利扣回",
  refund: "退款冲回",
  refund_commission: "佣金冲回",
  refund_commission_clawback: "让利退回",
  withdraw: "提现到人民币钱包",
  credit: "入账",
  debit: "扣款",
};
const EVENT_LABEL = STORE_ACCOUNT_EVENT_LABEL;

export function WangkaStoreAccountCard({ onChanged }: { onChanged?: () => void }) {
  const utils = trpc.useUtils();
  const stores = trpc.commerce.stores.useQuery(undefined, { retry: 1 });
  const store = (stores.data || []).find((item: any) => item.storeKey === "wangka");
  const account = trpc.commerce.storeAccount.useQuery(
    { storeId: store?.id ?? 0, limit: 6 },
    { enabled: Boolean(store?.id), retry: 1 }
  );
  const [amount, setAmount] = useState("");
  const [recipientId, setRecipientId] = useState<number | null>(null);
  const requestId = useRef<string | null>(null);
  const setOwner = trpc.commerce.setStoreOwner.useMutation({
    onSuccess: () => {
      toast.success("已设置当前店长");
      void utils.commerce.storeAccount.invalidate();
      void utils.commerce.stores.invalidate();
    },
    onError: (error) => toast.error(error.message || "设置店长失败"),
  });
  const withdraw = trpc.commerce.withdrawStoreAccount.useMutation({
    onSuccess: (result) => {
      toast.success(`已提现 ¥${result.amount} 到 ${result.recipientName || "所选管理员"} 的人民币钱包`);
      setAmount("");
      requestId.current = null;
      void utils.commerce.storeAccount.invalidate();
      onChanged?.();
    },
    onError: (error) => toast.error(error.message || "提现失败"),
  });
  const reconcile = trpc.commerce.reconcileDistribution.useMutation({
    onSuccess: (result) => {
      toast.success(result.settledOrders ? `已结算 ${result.settledOrders} 笔已收货订单` : "没有待结算的已收货订单");
      void utils.commerce.storeAccount.invalidate();
      onChanged?.();
    },
    onError: (error) => toast.error(error.message || "结算失败"),
  });

  useEffect(() => {
    requestId.current = null;
  }, [amount]);

  if (!store || account.isLoading || !account.data) return null;
  const data: any = account.data;
  const access = data.access;
  const entries = data.entries || [];
  const admins: any[] = Array.isArray(data.admins) && data.admins.length
    ? data.admins
    : data.store.ownerUserId
      ? [{ userId: data.store.ownerUserId, name: data.store.ownerName || "店长", role: "owner", isOwner: true }]
      : [];
  const recipientUserId = admins.some((admin) => admin.userId === recipientId)
    ? recipientId
    : admins.find((admin) => admin.isOwner)?.userId ?? admins[0]?.userId ?? null;

  function submitWithdraw() {
    if (!store?.id || withdraw.isPending) return;
    if (!recipientUserId) {
      toast.error("请选择收款管理员");
      return;
    }
    const value = amount.trim();
    if (!/^\d+(\.\d{1,2})?$/.test(value) || Number(value) <= 0) {
      toast.error("请输入正确的提现金额，最多两位小数");
      return;
    }
    if (Number(value) > Number(data.availableBalance)) {
      toast.error("提现金额不能超过店铺账户可用余额");
      return;
    }
    const id = requestId.current ?? crypto.randomUUID();
    requestId.current = id;
    withdraw.mutate({ storeId: store.id, recipientUserId, amount: value, requestId: id });
  }

  return (
    <section className="rounded-2xl p-3.5" style={{ background: WK.paper, border: `1px solid ${WK.line}` }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold" style={{ color: WK.muted }}>
            <Wallet size={13} style={{ color: WK.primary }} />店铺账户
          </div>
          <div className="mt-1 text-[24px] font-bold leading-none" style={{ color: WK.ink }}>
            {money(data.availableBalance)}
          </div>
          <div className="mt-1 text-[9px]" style={{ color: WK.subtle }}>
            待结算 {money(data.pendingBalance)} · 订单发货 15 天后自动结算到店铺账户，钱不属于某个管理员
          </div>
        </div>
        <div className="shrink-0 rounded-full px-2 py-1 text-[9px] font-semibold" style={{ background: WK.primarySoft, color: WK.primary }}>
          {data.store.ownerName ? `店长 ${data.store.ownerName}` : "店长未设置"}
        </div>
      </div>

      {!data.store.ownerUserId && access.isSuperAdmin ? (
        <button
          type="button"
          disabled={setOwner.isPending}
          onClick={() => store?.id && setOwner.mutate({ storeId: store.id })}
          className="mt-3 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[12px] font-semibold disabled:opacity-50"
          style={{ background: WK.primary, color: "#FFFFFF" }}
        >
          {setOwner.isPending ? <Loader2 size={14} className="animate-spin" /> : null}
          设我为店长
        </button>
      ) : null}

      {access.canWithdraw ? (
        <div className="mt-3 space-y-2">
          <label className="block text-[10px] font-semibold" style={{ color: WK.muted }}>
            提现到哪位管理员
          </label>
          <select
            value={recipientUserId ?? ""}
            onChange={(event) => setRecipientId(Number(event.target.value) || null)}
            className="h-10 w-full rounded-xl border bg-white px-3 text-[12px] font-semibold outline-none"
            style={{ borderColor: WK.line, color: WK.ink }}
          >
            {admins.map((admin) => (
              <option key={admin.userId} value={admin.userId}>
                {admin.name || `管理员 ${admin.userId}`}{admin.isOwner ? "（店长）" : "（管理员）"}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <input
              inputMode="decimal"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              placeholder="提现金额"
              className="h-10 min-w-0 flex-1 rounded-xl border bg-white px-3 text-[13px] outline-none"
              style={{ borderColor: WK.line, color: WK.ink }}
            />
            <button
              type="button"
              disabled={withdraw.isPending || !recipientUserId}
              onClick={submitWithdraw}
              className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-4 text-[12px] font-semibold disabled:opacity-50"
              style={{ background: WK.primary, color: "#FFFFFF" }}
            >
              {withdraw.isPending ? <Loader2 size={14} className="animate-spin" /> : null}
              确认提现
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-3 rounded-xl px-3 py-2 text-[10px] leading-4" style={{ background: WK.canvas, color: WK.muted }}>
          店铺管理员都可以发起提现，并可选择本店任意一位店长或管理员作为收款人；钱仍先归店铺。
        </p>
      )}

      <button
        type="button"
        disabled={reconcile.isPending}
        onClick={() => store?.id && reconcile.mutate({ storeId: store.id })}
        className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-[11px] font-semibold disabled:opacity-50"
        style={{ background: WK.canvas, color: WK.muted }}
      >
        {reconcile.isPending ? <Loader2 size={13} className="animate-spin" /> : null}
        结算已收货订单
      </button>

      {entries.length ? (
        <div className="mt-3 space-y-1.5 border-t pt-2.5" style={{ borderColor: WK.line }}>
          {entries.slice(0, 4).map((entry: any) => (
            <div key={entry.id} className="flex items-center justify-between gap-2 text-[10px]">
              <span className="min-w-0 truncate" style={{ color: WK.muted }}>
                {EVENT_LABEL[entry.eventType] || entry.eventType}
                {entry.note ? ` · ${entry.note}` : ""}
              </span>
              <span className="shrink-0 font-semibold" style={{ color: Number(entry.amount) < 0 ? WK.muted : WK.success }}>
                {Number(entry.amount) < 0 ? "-" : "+"}{money(Math.abs(Number(entry.amount)))}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-[10px]" style={{ color: WK.subtle }}>还没有店铺账户流水。</p>
      )}
    </section>
  );
}
