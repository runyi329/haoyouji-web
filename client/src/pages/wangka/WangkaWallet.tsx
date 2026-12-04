import { useLayoutEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { clearLedgerViewAsState } from "@/lib/authIdentity";
import Wallet from "../Wallet";

/**
 * 旺咔钱包入口。
 * 资金、充值、提现、转账、流水等功能完全复用全局钱包，
 * 仅在 Wallet.tsx 的 WALLET_VERSION_ENTRIES 中替换旺咔主题。
 */
export default function WangkaWallet() {
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    let mounted = true;
    clearLedgerViewAsState();
    // 钱包旧查询 key 没有身份维度，先取消并移除再挂载本人钱包，避免显示旧缓存。
    const predicate = (query: { queryKey: readonly unknown[] }) => {
      const route = query.queryKey[0];
      if (!Array.isArray(route)) return false;
      return route[0] === "recharge"
        || (route[0] === "ledger" && route[1] === "afGetMyRechargeHistory");
    };
    void queryClient.cancelQueries({ predicate }).finally(() => {
      queryClient.removeQueries({ predicate });
      if (mounted) setReady(true);
    });
    return () => { mounted = false; };
  }, [queryClient]);

  if (!ready) return <div className="min-h-screen bg-[#FFF9F3]" aria-label="正在读取本人钱包" />;
  return <Wallet appearance="wangka" />;
}
