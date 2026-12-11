import { toast } from "sonner";

/**
 * 52 号账本普通用户的「脉动链上」入口。
 *
 * 当前为一体化占位卡：DApp 域名确定后，只需替换 WEB3_WORKBENCH_URL。
 * 资方用户不渲染此组件；是否渲染由 LedgerDetail 的
 * `isCustomAF && !effectiveIsFunder` 条件控制。
 */
const WEB3_WORKBENCH_URL = "";

export function Ledger52Web3Entry() {
  const available = Boolean(WEB3_WORKBENCH_URL);

  const openWorkbench = () => {
    if (!WEB3_WORKBENCH_URL) {
      toast.message("脉动链上工作台即将开放");
      return;
    }
    window.open(WEB3_WORKBENCH_URL, "_blank", "noopener,noreferrer");
  };

  return (
    <button
      type="button"
      onClick={openWorkbench}
      className="relative block w-full overflow-hidden rounded-2xl text-left transition-transform active:scale-[0.99]"
      style={{ boxShadow: "0 10px 26px rgba(8, 12, 30, 0.28)" }}
      aria-label={available ? "打开脉动链上工作台" : "脉动链上工作台即将开放"}
    >
      <img
        src="/web3/pulse-chain-entry.webp"
        alt="脉动链上"
        className="block h-auto w-full select-none"
        draggable={false}
        loading="eager"
        decoding="async"
      />
    </button>
  );
}
