import { useLocation } from "wouter";

const RED = "#D32F2F";

/**
 * 共享账本“钱（账本）/ 货（库存）”主切换：
 * 钱 = 现有流水账；货 = 库存入库与物品台账。
 */
export function MoneyGoodsTabs({ ledgerId, active }: { ledgerId: number; active: "money" | "goods" }) {
  const [, setLocation] = useLocation();
  const tab = (key: "money" | "goods", label: string, sub: string) => (
    <button
      type="button"
      onClick={() => {
        if (key === active) return;
        setLocation(key === "money" ? `/ledger/${ledgerId}/add` : `/ledger/${ledgerId}/inventory`);
      }}
      className="flex-1 py-2 text-sm text-center transition-colors flex items-center justify-center gap-1"
      style={key === active ? { background: RED, color: "#fff", fontWeight: 600, borderRadius: 6 } : { color: "#757575" }}
    >
      {label}
      <span className="text-[11px] font-normal" style={{ color: key === active ? "rgba(255,255,255,0.82)" : "#9E9E9E" }}>
        {sub}
      </span>
    </button>
  );
  return (
    <div className="px-4 py-3 flex-shrink-0">
      <div className="bg-white rounded-lg flex overflow-hidden shadow-sm p-1 gap-1">
        {tab("money", "钱", "账本")}
        {tab("goods", "货", "库存")}
      </div>
    </div>
  );
}
