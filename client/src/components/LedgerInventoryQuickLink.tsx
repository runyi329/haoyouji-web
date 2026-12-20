import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Boxes, Plus, Search, X } from "lucide-react";
import { trpc } from "@/lib/trpc";

/**
 * 记账页的“同时入库”快捷衔接：
 * 以流水账为主，记支出时顺手勾选，即可把本次进货写入库存，无需单独录入入库单。
 */

export type InventoryQuickLine = {
  itemId: number;
  name: string;
  unit: string | null;
  qty: string;
  unitPrice: string;
};

export type InventoryItemOption = {
  id: number;
  name: string;
  spec: string | null;
  unit: string | null;
  price: number;
  stockQty: number;
};

const RED = "#D32F2F";
const GOLD = "#C9A84C";

export function LedgerInventoryQuickLink({
  ledgerId,
  amount,
  enabled,
  onEnabledChange,
  lines,
  onLinesChange,
}: {
  ledgerId: number;
  /** 账目金额（元），用于自动带出单价与核对合计 */
  amount: number;
  enabled: boolean;
  onEnabledChange: (value: boolean) => void;
  lines: InventoryQuickLine[];
  onLinesChange: (lines: InventoryQuickLine[]) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [newName, setNewName] = useState("");
  const [newSpec, setNewSpec] = useState("");
  const [newUnit, setNewUnit] = useState("");
  const [newQty, setNewQty] = useState("1");
  const [newPrice, setNewPrice] = useState("");

  const utils = trpc.useUtils();
  const inventoryQuery = trpc.ledgerInventory.get.useQuery(
    { ledgerId },
    { enabled, staleTime: 30_000 },
  );
  const saveItemMutation = trpc.ledgerInventory.saveItem.useMutation();

  const items: InventoryItemOption[] = (inventoryQuery.data?.items || []) as any;

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return items;
    return items.filter((item) =>
      `${item.name} ${item.spec || ""}`.toLowerCase().includes(kw),
    );
  }, [items, keyword]);

  const totalQty = lines.reduce((sum, line) => sum + (Number(line.qty) || 0), 0);
  const totalAmount = lines.reduce(
    (sum, line) => sum + (Number(line.qty) || 0) * (Number(line.unitPrice) || 0),
    0,
  );
  const amountDiff = Math.abs(totalAmount - amount) > 0.009;

  const autoPrice = (qty: number, price: number) => {
    if (price > 0) return String(price);
    if (qty > 0 && amount > 0) return (amount / qty).toFixed(2);
    return "";
  };

  const addItem = (item: InventoryItemOption) => {
    const existing = lines.find((line) => line.itemId === item.id);
    if (existing) {
      onLinesChange(lines.map((line) => line.itemId === item.id
        ? { ...line, qty: String((Number(line.qty) || 0) + 1) }
        : line));
      return;
    }
    onLinesChange([
      ...lines,
      {
        itemId: item.id,
        name: item.name,
        unit: item.unit,
        qty: "1",
        unitPrice: autoPrice(1, item.price),
      },
    ]);
  };

  const updateLine = (itemId: number, patch: Partial<InventoryQuickLine>) => {
    onLinesChange(lines.map((line) => (line.itemId === itemId ? { ...line, ...patch } : line)));
  };

  const removeLine = (itemId: number) => {
    onLinesChange(lines.filter((line) => line.itemId !== itemId));
  };

  const normalizeName = (value: string) => value.replace(/\s+/g, "").toLowerCase();
  const sameNameItem = items.find((item) => normalizeName(item.name) === normalizeName(newName));

  const handleCreateItem = async () => {
    const name = newName.trim();
    if (!name) {
      toast.error("请填写物品名称");
      return;
    }
    if (sameNameItem) {
      addItem(sameNameItem);
      setCreateOpen(false);
      toast(`库存里已有「${sameNameItem.name}」，已直接加入`);
      return;
    }
    const qty = Number(newQty);
    if (!(qty > 0)) {
      toast.error("请填写入库数量");
      return;
    }
    try {
      const created = await saveItemMutation.mutateAsync({
        ledgerId,
        name,
        spec: newSpec.trim() || null,
        unit: newUnit.trim() || null,
        price: Number(newPrice) > 0 ? Number(newPrice) : (amount > 0 ? Number((amount / qty).toFixed(2)) : 0),
        inMode: "manual",
        openingQty: 0,
      });
      const price = Number(newPrice) > 0 ? Number(newPrice) : (amount > 0 ? amount / qty : 0);
      onLinesChange([
        ...lines,
        {
          itemId: created.id,
          name,
          unit: newUnit.trim() || null,
          qty: String(qty),
          unitPrice: price > 0 ? price.toFixed(2) : "",
        },
      ]);
      await utils.ledgerInventory.get.invalidate({ ledgerId });
      setCreateOpen(false);
      setNewName("");
      setNewSpec("");
      setNewUnit("");
      setNewQty("1");
      setNewPrice("");
      toast.success(created.existing ? `库存里已有「${name}」，已直接加入` : `已添加物品「${name}」`);
    } catch (error: any) {
      toast.error(error?.message || "添加物品失败");
    }
  };

  const numInput = (value: string, onChange: (v: string) => void, placeholder: string) => (
    <input
      type="text"
      inputMode="decimal"
      value={value}
      placeholder={placeholder}
      onChange={(e) => {
        if (/^\d*\.?\d{0,3}$/.test(e.target.value) || e.target.value === "") onChange(e.target.value);
      }}
      onFocus={(e) => e.currentTarget.select()}
      className="h-8 w-full rounded-md border border-gray-200 bg-white px-2 text-sm text-[#222222] outline-none focus:border-[#D32F2F]"
    />
  );

  return (
    <div className="bg-white mt-1">
      <button
        type="button"
        onClick={() => {
          const next = !enabled;
          onEnabledChange(next);
          if (!next) onLinesChange([]);
        }}
        className="w-full px-4 py-3 flex items-center justify-between active:bg-gray-50"
      >
        <span className="flex items-center gap-2">
          <Boxes className="w-4 h-4" style={{ color: enabled ? RED : "#9E9E9E" }} />
          <span className="text-sm text-[#222222]">这笔是进货，同时入库</span>
          {enabled && lines.length > 0 && (
            <span className="text-[11px] text-gray-400">已选 {lines.length} 种</span>
          )}
        </span>
        <span
          className="relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors"
          style={{ background: enabled ? RED : "#D5D5D5" }}
        >
          <span
            className="inline-block h-5 w-5 rounded-full bg-white shadow transition-transform"
            style={{ transform: enabled ? "translateX(22px)" : "translateX(2px)" }}
          />
        </span>
      </button>

      {enabled && (
        <div className="px-4 pb-3">
          {lines.length > 0 && (
            <div className="rounded-lg border border-gray-100 divide-y divide-gray-100">
              {lines.map((line) => (
                <div key={line.itemId} className="py-2 flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[#222222]">{line.name}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-gray-400">
                      <span className="w-14">数量</span>
                      <div className="w-16">{numInput(line.qty, (v) => updateLine(line.itemId, { qty: v }), "0")}</div>
                      <span className="w-6">{line.unit || ""}</span>
                      <span className="w-8 text-right">单价</span>
                      <div className="w-20">{numInput(line.unitPrice, (v) => updateLine(line.itemId, { unitPrice: v }), "0.00")}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`移除${line.name}`}
                    onClick={() => removeLine(line.itemId)}
                    className="p-1.5 text-gray-300 hover:text-[#D32F2F]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="flex-1 h-9 rounded-lg border border-[#D32F2F] text-[#D32F2F] text-sm font-medium flex items-center justify-center gap-1 active:bg-red-50"
            >
              <Plus className="w-4 h-4" />
              选择物品
            </button>
            <button
              type="button"
              onClick={() => {
                setNewPrice(amount > 0 ? "" : "");
                setCreateOpen(true);
              }}
              className="flex-1 h-9 rounded-lg border border-gray-200 text-[#555555] text-sm font-medium flex items-center justify-center gap-1 active:bg-gray-50"
            >
              <Plus className="w-4 h-4" />
              新建物品
            </button>
          </div>

          {lines.length === 0 && (
            <p className="mt-2 text-[11px] leading-4 text-gray-400">
              从已有物品里选，或直接新建；数量和单价会写入库存台账，不影响这笔账目金额。
            </p>
          )}
          {lines.length > 0 && (
            <p className="mt-2 text-[11px] leading-4" style={{ color: amountDiff ? "#B26A00" : GOLD }}>
              入库合计 {totalQty} 件 / {totalAmount.toFixed(2)} 元
              {amountDiff ? `，与账目金额 ${amount.toFixed(2)} 元不一致，可修改单价` : "，与账目金额一致"}
            </p>
          )}
        </div>
      )}

      {pickerOpen && (
        <div
          className="fixed inset-0 z-[260] flex items-end justify-center"
          style={{ background: "rgba(0,0,0,0.42)" }}
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-2xl bg-white"
            style={{ maxHeight: "76vh", display: "flex", flexDirection: "column" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 pt-4 pb-2 flex items-center justify-between">
              <span className="text-base font-semibold text-[#222222]">选择入库物品</span>
              <button type="button" onClick={() => setPickerOpen(false)} className="p-1 text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="px-4 pb-2">
              <div className="flex items-center gap-2 h-9 rounded-lg bg-[#F6F6F6] px-3">
                <Search className="w-4 h-4 text-gray-400" />
                <input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索物品名称"
                  className="flex-1 bg-transparent text-sm outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-4 pb-4">
              {inventoryQuery.isLoading && <div className="py-6 text-center text-sm text-gray-400">加载中...</div>}
              {!inventoryQuery.isLoading && filtered.length === 0 && (
                <div className="py-6 text-center">
                  <p className="text-sm text-gray-500">{items.length === 0 ? "库存里还没有物品" : "没有找到匹配的物品"}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setPickerOpen(false);
                      setNewName(keyword.trim());
                      setCreateOpen(true);
                    }}
                    className="mt-3 h-9 px-4 rounded-lg text-sm font-medium text-white"
                    style={{ background: RED }}
                  >
                    新建物品
                  </button>
                </div>
              )}
              {filtered.map((item) => {
                const picked = lines.find((line) => line.itemId === item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addItem(item)}
                    className="w-full py-2.5 flex items-center justify-between border-b border-gray-100 text-left active:bg-gray-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-[#222222]">{item.name}</span>
                      <span className="block text-[11px] text-gray-400">
                        现有 {item.stockQty}{item.unit || ""}{item.spec ? ` · ${item.spec}` : ""}
                      </span>
                    </span>
                    <span
                      className="ml-3 flex-shrink-0 text-xs font-medium px-2.5 py-1 rounded-full"
                      style={picked ? { background: "rgba(211,47,47,0.08)", color: RED } : { background: "#F6F6F6", color: "#666" }}
                    >
                      {picked ? `已加 ${picked.qty}${item.unit || ""}，再点 +1` : "加入"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {createOpen && (
        <div
          className="fixed inset-0 z-[270] flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.42)" }}
          onClick={() => setCreateOpen(false)}
        >
          <div className="mx-4 w-full max-w-sm rounded-2xl bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <span className="text-base font-semibold text-[#222222]">新建入库物品</span>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1 text-gray-400">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-3 space-y-2.5">
              <label className="block">
                <span className="text-xs text-gray-500">名称</span>
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="如：耗材、餐具、护理产品"
                  className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]"
                />
                {sameNameItem && (
                  <span className="mt-1 block text-[11px]" style={{ color: "#B26A00" }}>
                    库存里已有「{sameNameItem.name}」，将直接使用这个物品，不重复新建
                  </span>
                )}
              </label>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-xs text-gray-500">规格（选填）</span>
                  <input
                    value={newSpec}
                    onChange={(e) => setNewSpec(e.target.value)}
                    placeholder="如：500g/包"
                    className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-gray-500">单位（选填）</span>
                  <input
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    placeholder="箱/包/斤"
                    className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]"
                  />
                </label>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-xs text-gray-500">本次入库数量</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newQty}
                    onChange={(e) => {
                      if (/^\d*\.?\d{0,3}$/.test(e.target.value) || e.target.value === "") setNewQty(e.target.value);
                    }}
                    className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs text-gray-500">单价（留空按账目均摊）</span>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newPrice}
                    onChange={(e) => {
                      if (/^\d*\.?\d{0,2}$/.test(e.target.value) || e.target.value === "") setNewPrice(e.target.value);
                    }}
                    placeholder={amount > 0 && Number(newQty) > 0 ? (amount / Number(newQty)).toFixed(2) : "0.00"}
                    className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]"
                  />
                </label>
              </div>
            </div>
            <button
              type="button"
              onClick={handleCreateItem}
              disabled={saveItemMutation.isPending}
              className="mt-4 h-11 w-full rounded-xl text-sm font-semibold text-white disabled:opacity-60"
              style={{ background: RED }}
            >
              {saveItemMutation.isPending ? "保存中..." : "保存并加入本次入库"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
