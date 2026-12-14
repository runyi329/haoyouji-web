import { useLayoutEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { clearLedgerViewAsState } from "@/lib/authIdentity";
import Wallet from "../Wallet";
import "./amway-wallet.css";

/** 链上安利钱包：复用全局钱包资金与流水，只换安利深蓝主题和返回路径。 */
export default function AmwayWallet() {
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    let mounted = true;
    clearLedgerViewAsState();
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

  if (!ready) return <div className="min-h-screen bg-[#F8F5EF]" aria-label="正在读取本人钱包" />;
  return <Wallet appearance="amway" />;
}
