/**
 * 52 号账本的「脉动链上」入口。
 *
 * 普通用户与管理员在账本首页直接看到；资方在「D」页签中复用同一张卡片。
 */
const WEB3_WORKBENCH_URL = "/dapp";

export function Ledger52Web3Entry() {
  const openWorkbench = () => {
    window.open(WEB3_WORKBENCH_URL, "_blank", "noopener,noreferrer");
  };

  return (
    <button
      type="button"
      onClick={openWorkbench}
      className="relative block w-full overflow-hidden rounded-2xl text-left transition-transform active:scale-[0.99]"
      style={{ boxShadow: "0 10px 26px rgba(8, 12, 30, 0.28)" }}
      aria-label="打开脉动链上 DApp"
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
