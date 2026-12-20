import { useMemo, useState } from "react";
import { Boxes, ChevronRight, Tags } from "lucide-react";
import { trpc } from "@/lib/trpc";

/**
 * 首页（门店账本详情）“货”视图：与“钱”的统计 + 流水同一位置切换展示。
 * 默认是库存表（什么东西还剩多少），可切到入库 / 出库 / 盘点流水。
 * 不参与账本收支，入库金额只作参考。
 */

const RED = "#D32F2F";
const GOLD = "#B8892B";
const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const SOURCE_LABEL: Record<string, string> = { manual: "手动", tag: "标签", scan: "扫码" };

type Item = {
  id: number;
  name: string;
  spec: string | null;
  unit: string | null;
  price: number;
  stockQty: number;
  warnQty: number | null;
  warn: boolean;
  categoryPath: string | null;
  lastMoveAt: string | null;
  lastOperatorName: string | null;
};

type Move = {
  id: number;
  itemId: number;
  itemName: string;
  unit: string | null;
  kind: "in" | "out" | "adjust";
  qty: number;
  amount: number;
  stockAfter: number;
  source: "manual" | "tag" | "scan";
  recordId: number | null;
  operatorName: string | null;
  createdAt: string | null;
};

function fmtQty(n: number) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);
}

function fmtMoney(n: number) {
  return n.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function itemMatches(item: Item, kw: string) {
  if (!kw) return true;
  return `${item.name} ${item.spec || ""} ${item.categoryPath || ""}`.toLowerCase().includes(kw);
}

export function LedgerGoodsBoard({
  ledgerId,
  keyword = "",
  onOpenInventory,
}: {
  ledgerId: number;
  keyword?: string;
  onOpenInventory: (itemId?: number) => void;
}) {
  const query = trpc.ledgerInventory.get.useQuery({ ledgerId }, { enabled: Number.isFinite(ledgerId) && ledgerId > 0 });
  const [view, setView] = useState<"stock" | "moves">("stock");
  const [filter, setFilter] = useState<string>("all"); // all | warn | 分类名

  const items: Item[] = (query.data?.items || []) as any[];
  const moves: Move[] = (query.data?.moves || []) as any[];
  const kw = keyword.trim().toLowerCase();

  const searched = useMemo(() => items.filter((item) => itemMatches(item, kw)), [items, kw]);

  const categories = useMemo(() => {
    const order: string[] = [];
    for (const item of items) {
      const key = item.categoryPath || "未分类";
      if (!order.includes(key)) order.push(key);
    }
    return order;
  }, [items]);

  const summary = useMemo(() => {
    let qty = 0;
    let value = 0;
    let warn = 0;
    for (const item of searched) {
      qty += Number(item.stockQty) || 0;
      value += (Number(item.stockQty) || 0) * (Number(item.price) || 0);
      if (item.warn) warn += 1;
    }
    return { count: searched.length, qty, value, warn };
  }, [searched]);

  const grouped = useMemo(() => {
    const list = searched.filter((item) => {
      if (filter === "all") return true;
      if (filter === "warn") return item.warn;
      return (item.categoryPath || "未分类") === filter;
    });
    const map = new Map<string, Item[]>();
    for (const item of list) {
      const key = item.categoryPath || "未分类";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    for (const group of Array.from(map.values())) {
      group.sort((a, b) => {
        if (a.warn !== b.warn) return a.warn ? -1 : 1;
        const ta = a.lastMoveAt ? Date.parse(a.lastMoveAt.replace(" ", "T")) : 0;
        const tb = b.lastMoveAt ? Date.parse(b.lastMoveAt.replace(" ", "T")) : 0;
        return tb - ta || a.name.localeCompare(b.name, "zh-CN");
      });
    }
    return Array.from(map.entries());
  }, [searched, filter]);

  const days = useMemo(() => {
    const filtered = kw
      ? moves.filter((m) =>
          `${m.itemName} ${m.operatorName || ""} ${SOURCE_LABEL[m.source] || m.source}`.toLowerCase().includes(kw),
        )
      : moves;
    const map = new Map<string, Move[]>();
    for (const move of filtered) {
      const date = (move.createdAt || "").slice(0, 10) || "未知日期";
      if (!map.has(date)) map.set(date, []);
      map.get(date)!.push(move);
    }
    return Array.from(map.entries()).map(([date, records]) => {
      let qty = 0;
      let amount = 0;
      let other = 0;
      for (const r of records) {
        if (r.kind === "in") {
          qty += r.qty;
          amount += r.amount || 0;
        } else {
          other += 1;
        }
      }
      const summaryText = qty > 0
        ? `入:${fmtQty(qty)} 件${amount > 0 ? `, 额:${fmtMoney(amount)}` : ""}${other > 0 ? `, 调/出:${other} 笔` : ""}`
        : `调/出:${other} 笔`;
      return { date, records, summary: summaryText };
    });
  }, [moves, kw]);

  if (query.isLoading) {
    return <div className="py-12 text-center text-sm text-gray-400">加载库存...</div>;
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl bg-white px-4 py-10 text-center shadow-sm">
        <Boxes className="mx-auto h-10 w-10" style={{ color: "#E9DCC6" }} />
        <p className="mt-2 text-sm text-gray-500">库存还是空的，先添加要管的东西</p>
        <p className="mt-1 text-[11px] text-gray-400">比如耗材、餐具、护理产品；之后入库、出库、盘点都在这几样上加减</p>
        <button
          type="button"
          onClick={() => onOpenInventory()}
          className="mt-3 h-9 rounded-lg px-4 text-sm font-medium text-white"
          style={{ background: RED }}
        >
          添加物品
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* 货的口径统计：对应钱那边的“总支出 / 总收入 / 总结余” */}
      <div className="grid grid-cols-3 overflow-hidden rounded-xl bg-white shadow-sm">
        <div className="py-2.5 text-center">
          <div className="text-[11px] text-gray-400">物品</div>
          <div className="text-lg font-semibold tabular-nums text-[#222222]">{summary.count}</div>
        </div>
        <div className="border-x border-gray-100 py-2.5 text-center">
          <div className="text-[11px] text-gray-400">库存件数</div>
          <div className="text-lg font-semibold tabular-nums" style={{ color: GOLD }}>{fmtQty(summary.qty)}</div>
        </div>
        <div className="py-2.5 text-center">
          <div className="text-[11px] text-gray-400">待补货</div>
          <div className="text-lg font-semibold tabular-nums" style={{ color: summary.warn > 0 ? RED : "#222222" }}>{summary.warn}</div>
        </div>
      </div>

      {/* 库存表 / 流水 切换 + 筛选 */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        <div className="flex flex-shrink-0 rounded-lg bg-white p-0.5 shadow-sm">
          {([
            ["stock", "库存表"],
            ["moves", "流水"],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setView(key)}
              className="rounded-md px-2.5 py-1 text-xs"
              style={view === key ? { background: GOLD, color: "#fff", fontWeight: 600 } : { color: "#777" }}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "stock" && (
          <>
            {([
              ["all", "全部"],
              ...(items.some((i) => i.warn) ? [["warn", "待补货"]] : []),
              ...categories.map((c) => [c, c]),
            ] as const).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className="h-7 flex-shrink-0 whitespace-nowrap rounded-full border px-2.5 text-xs"
                style={filter === key
                  ? { borderColor: RED, background: "rgba(211,47,47,0.06)", color: RED, fontWeight: 600 }
                  : { borderColor: "#EEE", background: "#fff", color: "#666" }}
              >
                {label}
              </button>
            ))}
          </>
        )}
      </div>

      {view === "stock" && (
        <div className="space-y-3">
          {grouped.length === 0 && (
            <div className="rounded-xl bg-white px-4 py-8 text-center text-sm text-gray-400 shadow-sm">没有符合条件的物品</div>
          )}
          {grouped.map(([group, groupItems]) => (
            <div key={group} className="overflow-hidden rounded-xl bg-white shadow-sm">
              <div className="flex items-center gap-1 border-b border-gray-100 bg-[#FBFBFB] px-3 py-1.5 text-[11px] text-gray-400">
                <Tags className="h-3 w-3" /> {group}
                <span className="ml-auto">{groupItems.length} 种</span>
              </div>
              <div className="grid grid-cols-[1fr_auto_auto] gap-x-2 px-3 py-1 text-[10px] text-gray-300">
                <span>物品</span>
                <span className="text-right">现有</span>
                <span className="w-3.5" />
              </div>
              {groupItems.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenInventory(item.id)}
                  className={`grid w-full grid-cols-[1fr_auto_auto] items-center gap-x-2 px-3 py-2.5 text-left active:bg-gray-50 ${index > 0 ? "border-t border-gray-100" : ""}`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div
                      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-sm font-semibold"
                      style={{ background: item.warn ? "rgba(211,47,47,0.08)" : "#F6F2EA", color: item.warn ? RED : "#8A6D2F" }}
                    >
                      {item.name.slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-[#222222]">{item.name}</span>
                        {item.warn && (
                          <span
                            className="flex-shrink-0 rounded-full px-1.5 py-px text-[10px] font-medium leading-4"
                            style={{ background: "rgba(211,47,47,0.08)", color: RED }}
                          >
                            待补货
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-gray-400">
                        {item.spec ? `${item.spec} · ` : ""}单价 {fmtMoney(item.price)}
                        {item.lastMoveAt ? ` · ${item.lastMoveAt.slice(5, 16)}` : ""}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-base font-semibold tabular-nums" style={{ color: item.warn ? RED : "#222222" }}>
                      {fmtQty(item.stockQty)}
                    </span>
                    <span className="ml-0.5 text-[11px] text-gray-400">{item.unit || ""}</span>
                  </div>
                  <ChevronRight className="h-3.5 w-3.5 text-gray-300" />
                </button>
              ))}
            </div>
          ))}
        </div>
      )}

      {view === "moves" && (
        <div className="space-y-3">
          {days.length === 0 && (
            <div className="rounded-xl bg-white px-4 py-8 text-center text-sm text-gray-400 shadow-sm">还没有库存流水</div>
          )}
          {days.map((day) => (
            <div key={day.date}>
              <div className="flex items-center justify-between pl-2 text-xs text-gray-500" style={{ margin: "3px 0" }}>
                <span>
                  {day.date} {WEEK[new Date(`${day.date}T00:00:00`).getDay()] || ""}
                </span>
                <span className="pr-2">{day.summary}</span>
              </div>
              <div className="overflow-hidden rounded-xl bg-white shadow-sm">
                {day.records.map((move, index) => {
                  const isIn = move.kind === "in";
                  const sign = isIn ? "+" : move.kind === "adjust" ? "→ " : "-";
                  const valueText = move.kind === "adjust" ? `存 ${fmtQty(move.stockAfter)}` : `${sign}${fmtQty(move.qty)}`;
                  const via = move.recordId ? "记账入库" : SOURCE_LABEL[move.source] || move.source;
                  return (
                    <div
                      key={move.id}
                      className={`flex items-center gap-3 px-3 py-2.5 ${index > 0 ? "border-t border-gray-100" : ""}`}
                    >
                      <div
                        className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-xs font-semibold"
                        style={{ background: "linear-gradient(135deg, #F6E7C1, #E2C27A)", color: "#7A4B00" }}
                      >
                        {move.itemName.slice(0, 1)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-[#222222]">{move.itemName}</div>
                        <div className="mt-0.5 flex flex-wrap gap-x-1.5 text-[11px] text-gray-400">
                          <span className="whitespace-nowrap">{(move.createdAt || "").slice(11, 16)}</span>
                          <span className="whitespace-nowrap">· {via}</span>
                          {move.operatorName && <span className="whitespace-nowrap">· {move.operatorName}</span>}
                          {isIn && move.amount > 0 && <span className="whitespace-nowrap">· {fmtMoney(move.amount)} 元</span>}
                        </div>
                      </div>
                      <div className="flex-shrink-0 whitespace-nowrap text-sm font-semibold" style={{ color: isIn ? GOLD : "#8A8A8A" }}>
                        {valueText}
                        <span className="ml-0.5 text-[11px] font-normal text-gray-400">{move.unit || ""}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={() => onOpenInventory()}
        className="flex h-10 w-full items-center justify-center gap-1 rounded-xl bg-white text-sm font-medium shadow-sm"
        style={{ color: GOLD }}
      >
        打开库存台账
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
