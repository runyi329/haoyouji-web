import { useLayoutEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { clearLedgerViewAsState } from "@/lib/authIdentity";
import Wallet from "../Wallet";
import "./beauty-wallet.css";

/**
 * 奢贝美容院钱包入口。
 * 资金、充值、提现、转账、流水完全复用全局钱包，只替换奢贝主题与返回路径。
 */
export default function BeautyWallet() {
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

  if (!ready) return <div className="min-h-screen bg-[#F7F5F2]" aria-label="正在读取本人钱包" />;
  return <Wallet appearance="beauty" />;
}
