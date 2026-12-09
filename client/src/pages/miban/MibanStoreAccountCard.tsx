// @ts-nocheck
import { useEffect, useRef, useState } from "react";
import { Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

const EVENT_LABEL: Record<string, string> = {
  order_settlement: "订单结算",
  commission: "分销佣金",
  commission_clawback: "分销让利扣回",
  refund: "退款冲回",
  refund_commission: "佣金冲回",
  refund_commission_clawback: "让利退回",
  withdraw: "提现到个人钱包",
  credit: "入账",
  debit: "扣款",
};

function money(value: unknown): string {
  return `¥${Number(value || 0).toFixed(2)}`;
}

export function MibanStoreAccountCard({
  storeId,
  storeName,
  onChanged,
}: {
  storeId: number;
  storeName: string;
  onChanged?: () => void;
}) {
  const utils = trpc.useUtils();
  const [amount, setAmount] = useState("");
  const requestId = useRef<string | null>(null);
  const account = trpc.commerce.storeAccount.useQuery(
    { storeId, limit: 6 },
    { enabled: storeId > 0, retry: 1 }
  );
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
      toast.success(`已提现 ${money(result.amount)} 到你的个人钱包`);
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
    setAmount("");
  }, [storeId]);

  if (!account.data) {
    return account.isLoading ? (
      <div className="rounded-2xl bg-white p-4 text-[11px] text-gray-400">正在读取店铺账户…</div>
    ) : null;
  }

  const data: any = account.data;
  const access = data.access;
  const entries: any[] = Array.isArray(data.entries) ? data.entries : [];

  function submitWithdraw() {
    if (withdraw.isPending) return;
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
    withdraw.mutate({ storeId, amount: value, requestId: id });
  }

  return (
    <section className="rounded-2xl bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold text-gray-400">
            <Wallet className="h-3.5 w-3.5 text-orange-500" />
            店铺账户
          </div>
          <div className="mt-1 text-[24px] font-bold leading-none text-gray-900">
            {money(data.availableBalance)}
          </div>
          <div className="mt-1 text-[9px] text-gray-400">
            {storeName || data.store?.name || "当前店铺"} · 待结算 {money(data.pendingBalance)} · 钱属于店铺，不属于某个管理员
          </div>
        </div>
        <span className="shrink-0 rounded-full bg-orange-50 px-2 py-1 text-[9px] font-semibold text-orange-700">
          {data.store?.ownerName ? `店长 ${data.store.ownerName}` : "店长未设置"}
        </span>
      </div>

      {!data.store?.ownerUserId && access?.isSuperAdmin ? (
        <button
          type="button"
          disabled={setOwner.isPending}
          onClick={() => setOwner.mutate({ storeId })}
          className="mt-3 flex min-h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-orange-600 text-[12px] font-semibold text-white disabled:opacity-50"
        >
          {setOwner.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
          设我为店长
        </button>
      ) : null}

      {access?.canWithdraw ? (
        <div className="mt-3 flex gap-2">
          <input
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="提现金额"
            className="h-10 min-w-0 flex-1 rounded-xl bg-gray-50 px-3 text-[13px] text-gray-800 outline-none placeholder:text-gray-400"
          />
          <button
            type="button"
            disabled={withdraw.isPending}
            onClick={submitWithdraw}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-orange-600 px-4 text-[12px] font-semibold text-white disabled:opacity-50"
          >
            {withdraw.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            提到我的钱包
          </button>
        </div>
      ) : (
        <p className="mt-3 rounded-xl bg-gray-50 px-3 py-2 text-[10px] leading-4 text-gray-500">
          只有当前店长可以把店铺账户提现到自己的个人钱包；其他管理员可以查看余额和流水。
        </p>
      )}

      <button
        type="button"
        disabled={reconcile.isPending}
        onClick={() => reconcile.mutate({ storeId })}
        className="mt-2 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-gray-50 text-[11px] font-semibold text-gray-600 disabled:opacity-50"
      >
        {reconcile.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        结算已收货订单
      </button>

      {entries.length ? (
        <div className="mt-3 space-y-1.5 border-t border-gray-100 pt-2.5">
          {entries.slice(0, 4).map((entry: any) => (
            <div key={entry.id} className="flex items-center justify-between gap-2 text-[10px]">
              <span className="min-w-0 truncate text-gray-500">
                {EVENT_LABEL[entry.eventType] || entry.eventType}
                {entry.note ? ` · ${entry.note}` : ""}
              </span>
              <span className={`shrink-0 font-semibold ${Number(entry.amount) < 0 ? "text-gray-500" : "text-emerald-600"}`}>
                {Number(entry.amount) < 0 ? "-" : "+"}{money(Math.abs(Number(entry.amount)))}
              </span>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-[10px] text-gray-400">还没有店铺账户流水。</p>
      )}
    </section>
  );
}
