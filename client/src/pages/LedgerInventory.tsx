import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams, useSearch } from "wouter";
import { toast } from "sonner";
import QRCode from "qrcode";
import {
  Boxes,
  ChevronDown,
  ChevronLeft,
  Download,
  PackagePlus,
  Pencil,
  Plus,
  ScanLine,
  Search,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import { trpc } from "@/lib/trpc";
import { isVenueLedger } from "@/data/venueLedgers";

const CameraScanner = lazy(() =>
  import("@/components/scanner/CameraScanner").then((m) => ({ default: m.CameraScanner })),
);

type Category = { id: number; name: string; parentId: number | null };
type Item = {
  id: number;
  name: string;
  spec: string | null;
  unit: string | null;
  price: number;
  stockQty: number;
  warnQty: number | null;
  tag: string | null;
  categoryId: number | null;
  categoryPath: string | null;
  inMode: "manual" | "tag" | "scan";
  scanCode: string | null;
  barcodes: string[];
  lastMoveAt: string | null;
  lastOperatorName: string | null;
  warn: boolean;
};
type Move = {
  id: number;
  itemId: number;
  itemName: string;
  unit: string | null;
  kind: "in" | "out" | "adjust";
  qty: number;
  unitPrice: number;
  amount: number;
  stockBefore: number;
  stockAfter: number;
  source: "manual" | "tag" | "scan";
  recordId: number | null;
  note: string | null;
  supplier: string | null;
  operatorName: string | null;
  createdAt: string | null;
};
type Line = { itemId: number; name: string; unit: string | null; qty: string; unitPrice: string };

const RED = "#D32F2F";
const GOLD = "#C9A84C";
const SOURCE_LABEL: Record<string, string> = { manual: "手动", tag: "标签", scan: "扫码" };

function fmtQty(n: number) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 1000) / 1000);
}
function fmtMoney(n: number) {
  return Number(n || 0).toFixed(2);
}

/** 三级分类树工具 */
function buildTree(categories: Category[]) {
  const byParent = new Map<number | null, Category[]>();
  for (const c of categories) {
    const key = c.parentId === null || c.parentId === undefined ? null : Number(c.parentId);
    if (!byParent.has(key)) byParent.set(key, []);
    byParent.get(key)!.push(c);
  }
  const pathOf = (id: number | null | undefined, depth = 0): string => {
    if (!id || depth > 4) return "";
    const c = categories.find((x) => x.id === id);
    if (!c) return "";
    const parent = pathOf(c.parentId, depth + 1);
    return parent ? `${parent}/${c.name}` : c.name;
  };
  return { byParent, pathOf };
}

/** 三级分类选择器（和记账页分类同一套） */
function CategoryPicker({
  categories,
  value,
  onChange,
}: {
  categories: Category[];
  value: number | null;
  onChange: (id: number | null, path: string) => void;
}) {
  const { byParent, pathOf } = buildTree(categories);
  const chain: number[] = [];
  let cursor = value;
  let guard = 0;
  while (cursor && guard < 5) {
    chain.unshift(Number(cursor));
    const node = categories.find((c) => c.id === cursor);
    cursor = node?.parentId ? Number(node.parentId) : null;
    guard += 1;
  }
  const levels: Category[][] = [];
  let parentKey: number | null = null;
  for (let i = 0; i < 3; i += 1) {
    const options = byParent.get(parentKey) || [];
    if (options.length === 0) break;
    levels.push(options);
    const chosen = chain[i];
    if (!chosen) break;
    parentKey = chosen;
  }
  const currentPath = value ? pathOf(value) : "";
  return (
    <div className="space-y-2">
      {levels.map((options, level) => (
        <div key={level} className="flex flex-wrap gap-1.5">
          {options.map((option) => {
            const selected = chain[level] === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onChange(option.id, pathOf(option.id))}
                className="px-2.5 py-1 rounded-full text-xs"
                style={selected ? { background: RED, color: "#fff" } : { background: "#F5F5F5", color: "#555" }}
              >
                {option.name}
              </button>
            );
          })}
        </div>
      ))}
      {levels.length === 0 && <p className="text-xs text-gray-400">账本还没有支出分类，可先不选</p>}
      {currentPath && (
        <div className="flex items-center justify-between text-xs text-gray-500">
          <span>已选：{currentPath}</span>
          <button type="button" className="text-gray-400 underline" onClick={() => onChange(null, "")}>清除</button>
        </div>
      )}
    </div>
  );
}

function numField(value: string, onChange: (v: string) => void, placeholder: string, digits = 3) {
  return (
    <input
      type="text"
      inputMode="decimal"
      value={value}
      placeholder={placeholder}
      onChange={(e) => {
        const re = new RegExp(`^\\d*\\.?\\d{0,${digits}}$`);
        if (re.test(e.target.value) || e.target.value === "" || e.target.value === "-") onChange(e.target.value);
      }}
      onFocus={(e) => e.currentTarget.select()}
      className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]"
    />
  );
}

/** 物品编辑弹层 */
function ItemEditor({
  ledgerId,
  categories,
  item,
  onClose,
  canSetWarn = true,
}: {
  ledgerId: number;
  categories: Category[];
  item: Item | null;
  onClose: () => void;
  canSetWarn?: boolean;
}) {
  const utils = trpc.useUtils();
  const [name, setName] = useState(item?.name || "");
  const [spec, setSpec] = useState(item?.spec || "");
  const [unit, setUnit] = useState(item?.unit || "");
  const [price, setPrice] = useState(item ? (item.price ? String(item.price) : "") : "");
  const [stock, setStock] = useState(item ? String(item.stockQty) : "0");
  const [warnQty, setWarnQty] = useState(item?.warnQty !== null && item?.warnQty !== undefined ? String(item.warnQty) : "");
  const [categoryId, setCategoryId] = useState<number | null>(item?.categoryId || null);
  const [categoryPath, setCategoryPath] = useState<string>(item?.categoryPath || "");
  const [inMode, setInMode] = useState<"manual" | "tag" | "scan">(item?.inMode === "scan" ? "scan" : "manual");
  const [barcodes, setBarcodes] = useState<string[]>(item?.barcodes || []);
  const [bindOpen, setBindOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const saveMutation = trpc.ledgerInventory.saveItem.useMutation();
  const deleteMutation = trpc.ledgerInventory.deleteItem.useMutation();
  const scanCodeMutation = trpc.ledgerInventory.ensureScanCode.useMutation();
  const resolveMutation = trpc.ledgerInventory.resolveScan.useMutation();

  const refreshQr = async (code: string | null) => {
    if (!code) {
      setQrDataUrl("");
      return;
    }
    try {
      const url = await QRCode.toDataURL(code, { width: 240, margin: 1, errorCorrectionLevel: "M" });
      setQrDataUrl(url);
    } catch {
      setQrDataUrl("");
    }
  };

  useEffect(() => {
    void refreshQr(item?.scanCode || null);
  }, [item?.id, item?.scanCode]);

  const ensureQr = async () => {
    if (!item?.id) return;
    if (item.scanCode) {
      void refreshQr(item.scanCode);
      return;
    }
    try {
      const result = await scanCodeMutation.mutateAsync({ ledgerId, itemId: item.id });
      await refreshQr(result.code);
      await utils.ledgerInventory.get.invalidate({ ledgerId });
    } catch (error: any) {
      toast.error(error?.message || "生成二维码失败");
    }
  };

  const handleBindCode = async (code: string) => {
    const trimmed = code.trim();
    if (!trimmed) return;
    if (barcodes.includes(trimmed)) {
      toast("这个码已绑定");
      setBindOpen(false);
      return;
    }
    try {
      const found = await resolveMutation.mutateAsync({ ledgerId, code: trimmed }).catch(() => null);
      if (found && found.id !== item?.id) {
        toast.error(`这个码已绑定在「${found.name}」上`);
        return;
      }
    } catch {
      /* 未识别即视为新码 */
    }
    setBarcodes([...barcodes, trimmed]);
    setBindOpen(false);
    toast.success("已加入待保存的码，保存后生效");
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("请填写物品名称");
      return;
    }
    try {
      await saveMutation.mutateAsync({
        ledgerId,
        itemId: item?.id,
        name: name.trim(),
        spec: spec.trim() || null,
        unit: unit.trim() || null,
        price: Number(price) > 0 ? Number(price) : 0,
        warnQty: warnQty.trim() === "" ? null : Math.max(0, Number(warnQty) || 0),
        categoryId,
        categoryPath: categoryPath || null,
        inMode,
        barcodes,
        openingQty: item ? (stock.trim() === "" ? null : Number(stock)) : (stock.trim() === "" ? 0 : Number(stock)),
      });
      await utils.ledgerInventory.get.invalidate({ ledgerId });
      toast.success(item ? "已保存" : "已添加物品");
      onClose();
    } catch (error: any) {
      toast.error(error?.message || "保存失败");
    }
  };

  const handleDelete = async () => {
    if (!item) return;
    if (!window.confirm(`确定删除「${item.name}」？历史入库记录会保留。`)) return;
    try {
      await deleteMutation.mutateAsync({ ledgerId, itemId: item.id });
      await utils.ledgerInventory.get.invalidate({ ledgerId });
      toast.success("已删除");
      onClose();
    } catch (error: any) {
      toast.error(error?.message || "删除失败");
    }
  };

  const modeOption = (key: "manual" | "tag" | "scan", label: string, hint: string) => (
    <button
      type="button"
      onClick={() => setInMode(key)}
      className="flex-1 rounded-lg border px-2 py-2 text-left"
      style={(inMode === key || (key === "manual" && inMode === "tag")) ? { borderColor: RED, background: "rgba(211,47,47,0.04)" } : { borderColor: "#E5E5E5" }}
    >
      <div className="text-sm font-medium" style={{ color: (inMode === key || (key === "manual" && inMode === "tag")) ? RED : "#222" }}>{label}</div>
      <div className="text-[10px] text-gray-400 leading-4">{hint}</div>
    </button>
  );

  return (
    <div className="fixed inset-0 z-[260] flex items-end justify-center" style={{ background: "rgba(0,0,0,0.42)" }} onClick={onClose}>
      <div
        className="w-full max-w-md rounded-t-2xl bg-white"
        style={{ maxHeight: "90vh", display: "flex", flexDirection: "column" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 pt-4 pb-2 flex items-center justify-between border-b border-gray-100">
          <span className="text-base font-semibold text-[#222]">{item ? "编辑物品" : "新增物品"}</span>
          <button type="button" onClick={onClose} className="p-1 text-gray-400">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
          <label className="block">
            <span className="text-xs text-gray-500">名称</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="如：耗材、餐具、护理产品" className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]" />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-xs text-gray-500">规格（选填）</span>
              <input value={spec} onChange={(e) => setSpec(e.target.value)} placeholder="500g/包" className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]" />
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">单位（选填）</span>
              <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="箱/包/斤" className="mt-1 h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]" />
            </label>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className="block">
              <span className="text-xs text-gray-500">参考单价</span>
              {numField(price, setPrice, "0.00", 2)}
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">当前库存</span>
              {numField(stock, setStock, "0")}
            </label>
            <label className="block">
              <span className="text-xs text-gray-500">补货预警</span>
              {canSetWarn ? (
                numField(warnQty, setWarnQty, "不设")
              ) : (
                <div className="mt-1 flex h-10 items-center rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm text-gray-500">
                  {item?.warnQty ? `低于 ${fmtQty(item.warnQty)} 提醒` : "仅管理员可设"}
                </div>
              )}
            </label>
          </div>
          <p className="-mt-1 text-[11px] leading-4 text-gray-400">
            {canSetWarn
              ? "补货预警：库存低于或等于这个数时，首页“货”会标红提醒补货；不填则不提醒。"
              : "补货预警由账本管理员设置。"}
          </p>

          <div>
            <span className="text-xs text-gray-500">分类标签（用于标签入库）</span>
            <div className="mt-1.5">
              <CategoryPicker
                categories={categories}
                value={categoryId}
                onChange={(id, path) => {
                  setCategoryId(id);
                  setCategoryPath(path);
                }}
              />
            </div>
          </div>

          <div>
            <span className="text-xs text-gray-500">默认入库方式（两种方式都能用，只是入库页优先展示）</span>
            <div className="mt-1.5 flex gap-2">
              {modeOption("manual", "选物品入库", "点分类标签或搜索点选")}
              {modeOption("scan", "扫码入库", "扫码即识别")}
            </div>
          </div>

          <div>
            <span className="text-xs text-gray-500">扫码码（厂家条码或二维码）</span>
            {item ? (
              <div className="mt-1.5 space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {barcodes.map((code) => (
                    <span key={code} className="inline-flex items-center gap-1 rounded-full bg-[#F5F5F5] px-2.5 py-1 text-xs text-gray-600">
                      {code.length > 18 ? `${code.slice(0, 16)}…` : code}
                      <button type="button" onClick={() => setBarcodes(barcodes.filter((c) => c !== code))} className="text-gray-400">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                  <button type="button" onClick={() => setBindOpen(true)} className="rounded-full border border-dashed px-2.5 py-1 text-xs" style={{ borderColor: RED, color: RED }}>
                    扫码录入
                  </button>
                  <input
                    type="text"
                    placeholder="手动输入后回车"
                    className="h-7 w-32 rounded-full border border-gray-200 px-3 text-xs outline-none"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleBindCode((e.target as HTMLInputElement).value);
                        (e.target as HTMLInputElement).value = "";
                      }
                    }}
                  />
                </div>
                <div className="rounded-lg bg-[#FAF7F2] p-3 flex items-center gap-3">
                  {qrDataUrl ? (
                    <>
                      <img src={qrDataUrl} alt="物品二维码" className="h-20 w-20 rounded bg-white p-1" />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-gray-600">专属二维码：打印贴在货箱或货架上，入库时扫一下即可识别</div>
                        <a href={qrDataUrl} download={`${item.name}-二维码.png`} className="mt-2 inline-flex items-center gap-1 text-xs font-medium" style={{ color: RED }}>
                          <Download className="w-3.5 h-3.5" /> 下载二维码
                        </a>
                      </div>
                    </>
                  ) : (
                    <button type="button" onClick={ensureQr} className="text-xs font-medium" style={{ color: RED }}>
                      生成专属二维码
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-1.5 text-xs text-gray-400">先保存物品，再生成专属二维码或扫码绑定厂家条码。</p>
            )}
          </div>
        </div>
        <div className="px-4 py-3 border-t border-gray-100 flex gap-2 safe-area-bottom">
          {item && (
            <button type="button" onClick={handleDelete} className="h-11 px-4 rounded-xl border border-gray-200 text-sm text-gray-500 flex items-center gap-1">
              <Trash2 className="w-4 h-4" /> 删除
            </button>
          )}
          <button type="button" onClick={handleSave} disabled={saveMutation.isPending} className="flex-1 h-11 rounded-xl text-sm font-semibold text-white disabled:opacity-60" style={{ background: RED }}>
            {saveMutation.isPending ? "保存中..." : "保存"}
          </button>
        </div>
      </div>

      {bindOpen && (
        <div className="fixed inset-0 z-[270] bg-black/60 flex flex-col" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between px-4 py-3 text-white">
            <span className="text-base font-semibold">扫描厂家条码</span>
            <button type="button" onClick={() => setBindOpen(false)} className="p-1">
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1">
            <Suspense fallback={<div className="p-6 text-center text-sm text-white/70">正在加载扫码...</div>}>
              <CameraScanner
                active
                onStart={() => undefined}
                onStop={() => undefined}
                onDetected={(code) => {
                  void handleBindCode(code);
                }}
                startLabel="打开手机相机扫描"
                brandTitle="绑定物品码"
                brandSubtitle="把厂家条码对准摄像头"
              />
            </Suspense>
          </div>
        </div>
      )}
    </div>
  );
}

export default function LedgerInventory() {
  const params = useParams<{ id: string }>();
  const ledgerId = Number(params.id);
  const [, setLocation] = useLocation();
  const search = useSearch();
  const utils = trpc.useUtils();

  const initialTab = (() => {
    const value = new URLSearchParams(search).get("tab");
    return value === "inbound" || value === "moves" ? value : "stock";
  })();
  const initialDirection: "in" | "out" = new URLSearchParams(search).get("dir") === "out" ? "out" : "in";
  const [tab, setTab] = useState<"stock" | "inbound" | "moves">(initialTab);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Item | null>(null);
  const [keyword, setKeyword] = useState("");

  // 库存只对门店账本（有封面的 105、108-128）开通
  const inventoryAvailable = isVenueLedger(ledgerId);
  const query = trpc.ledgerInventory.get.useQuery(
    { ledgerId },
    { enabled: inventoryAvailable && Number.isFinite(ledgerId) && ledgerId > 0 },
  );
  const categoriesQuery = trpc.ledger.getCategories.useQuery({ ledgerId, type: "expense" });
  const categories: Category[] = (categoriesQuery.data || []) as any;
  const items: Item[] = (query.data?.items || []) as any;
  const moves: Move[] = (query.data?.moves || []) as any;
  const summary = query.data?.summary || { itemCount: 0, warnCount: 0, stockValue: 0, totalQty: 0 };
  const { pathOf } = buildTree(categories);

  // 从首页库存表点某个物品进来：自动打开这个物品的编辑
  const focusItemId = useMemo(() => {
    const value = new URLSearchParams(search).get("item");
    return value ? Number(value) : null;
  }, [search]);
  useEffect(() => {
    if (!focusItemId || !items.length) return;
    const target = items.find((item) => item.id === focusItemId);
    if (target) {
      setEditingItem(target);
      setEditorOpen(true);
      setTab("stock");
      window.history.replaceState(null, "", `/ledger/${ledgerId}/inventory`);
    }
  }, [focusItemId, items, ledgerId]);

  const filteredItems = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    if (!kw) return items;
    return items.filter((item) => `${item.name} ${item.spec || ""} ${item.categoryPath || ""}`.toLowerCase().includes(kw));
  }, [items, keyword]);

  const grouped = useMemo(() => {
    const groups = new Map<string, Item[]>();
    for (const item of filteredItems) {
      const key = item.categoryPath || pathOf(item.categoryId) || "未分类";
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(item);
    }
    return Array.from(groups.entries());
  }, [filteredItems, pathOf]);

  if (!inventoryAvailable) {
    return (
      <div className="h-screen flex flex-col" style={{ background: "#FAF3ED" }}>
        <div className="text-white px-3 py-3 flex items-center gap-2 flex-shrink-0" style={{ background: RED }}>
          <button type="button" onClick={() => setLocation(`/ledger/${ledgerId}`)} aria-label="返回账本">
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-base font-semibold">库存</span>
        </div>
        <div className="p-4">
          <div className="rounded-xl bg-white p-5 shadow-sm text-center">
            <Boxes className="mx-auto h-10 w-10" style={{ color: "#E9DCC6" }} />
            <p className="mt-2 text-sm font-medium text-[#222]">这个账本没有开通库存</p>
            <p className="mt-1 text-[11px] text-gray-400">库存用于门店账本（105、108-128），记录物品还剩多少、进出多少</p>
            <button type="button" onClick={() => setLocation(`/ledger/${ledgerId}`)} className="mt-4 h-10 px-5 rounded-lg text-sm font-semibold text-white" style={{ background: RED }}>
              返回账本
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col" style={{ background: "#FAF3ED" }}>
      <div className="text-white px-3 py-3 flex items-center justify-between flex-shrink-0" style={{ background: RED }}>
        <button type="button" onClick={() => setLocation(`/ledger/${ledgerId}`)} aria-label="返回账本">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="text-base font-semibold">库存</span>
        <div className="flex items-center gap-2.5">
          {/* 红栏右侧“钱”按钮，一键切回记账 */}
          <button
            type="button"
            aria-label="切换到钱（记账）"
            title="去记账"
            onClick={() => setLocation(`/ledger/${ledgerId}/add`)}
            className="flex h-7 w-7 items-center justify-center rounded-full border text-[12px] font-semibold active:scale-95"
            style={{ background: "#FFFDF9", borderColor: "rgba(255,255,255,0.75)", color: RED }}
          >
            钱
          </button>
        </div>
      </div>

      <div className="px-4 mt-3 flex-shrink-0">
        <div className="grid grid-cols-3 rounded-xl bg-white overflow-hidden shadow-sm">
          <div className="py-2.5 text-center">
            <div className="text-[11px] text-gray-400">物品</div>
            <div className="text-base font-semibold text-[#222]">{summary.itemCount}</div>
          </div>
          <div className="py-2.5 text-center border-x border-gray-100">
            <div className="text-[11px] text-gray-400">库存金额</div>
            <div className="text-base font-semibold" style={{ color: GOLD }}>{fmtMoney(summary.stockValue)}</div>
          </div>
          <div className="py-2.5 text-center">
            <div className="text-[11px] text-gray-400">待补货</div>
            <div className="text-base font-semibold" style={{ color: summary.warnCount > 0 ? RED : "#222" }}>{summary.warnCount}</div>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-3 rounded-lg bg-white p-1 shadow-sm">
          {([
            ["stock", "库存", items.length],
            ["inbound", "出入库", null],
            ["moves", "流水", null],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className="py-2 text-sm rounded-md"
              style={tab === key ? { background: RED, color: "#fff", fontWeight: 600 } : { color: "#666" }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 pb-10">
        {query.isLoading && <div className="py-10 text-center text-sm text-gray-400">加载中...</div>}

        {tab === "stock" && !query.isLoading && (
          <div className="space-y-3">
            {items.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-2 h-9 flex-1 rounded-lg bg-white px-3 shadow-sm">
                  <Search className="w-4 h-4 text-gray-400" />
                  <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="搜索物品" className="flex-1 bg-transparent text-sm outline-none" />
                </div>
                <button
                  type="button"
                  aria-label="新增物品"
                  title="新增物品"
                  onClick={() => {
                    setEditingItem(null);
                    setEditorOpen(true);
                  }}
                  className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-white shadow-sm active:scale-95"
                  style={{ background: RED }}
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            )}
            {items.length === 0 && (
              <div className="rounded-xl bg-white p-5 shadow-sm">
                <div className="flex items-center gap-2">
                  <Boxes className="w-5 h-5" style={{ color: GOLD }} />
                  <span className="text-sm font-semibold text-[#222]">库存是空的，三步就能用起来</span>
                </div>
                <ol className="mt-3 space-y-2 text-sm text-gray-600 leading-5">
                  <li><span className="font-medium text-[#222]">1. 添加物品</span>：点右上角“物品”，写上要管的东西，可选分类标签和入库方式。</li>
                  <li><span className="font-medium text-[#222]">2. 入库</span>：切到“入库”，扫码，或从物品里点选（可按分类标签筛选），填数量确认。</li>
                  <li><span className="font-medium text-[#222]">3. 记账时顺手入库</span>：记支出时打开“这笔是进货，同时入库”，账目和库存一起完成。</li>
                </ol>
                <button
                  type="button"
                  onClick={() => {
                    setEditingItem(null);
                    setEditorOpen(true);
                  }}
                  className="mt-4 h-10 w-full rounded-lg text-sm font-semibold text-white"
                  style={{ background: RED }}
                >
                  添加第一个物品
                </button>
              </div>
            )}
            {grouped.map(([group, groupItems]) => (
              <div key={group} className="rounded-xl bg-white shadow-sm overflow-hidden">
                <div className="px-3 py-2 text-[11px] text-gray-400 bg-[#FBFBFB] border-b border-gray-100 flex items-center gap-1">
                  <Tags className="w-3 h-3" /> {group}
                </div>
                {groupItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setEditingItem(item);
                      setEditorOpen(true);
                    }}
                    className="w-full px-3 py-2.5 flex items-center gap-3 border-b border-gray-50 last:border-b-0 text-left active:bg-gray-50"
                  >
                    <div
                      className="h-9 w-9 rounded-lg flex items-center justify-center text-sm font-semibold flex-shrink-0"
                      style={{ background: item.warn ? "rgba(211,47,47,0.08)" : "#F6F2EA", color: item.warn ? RED : "#8A6D2F" }}
                    >
                      {item.name.slice(0, 1)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-[#222]">{item.name}</span>
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-[#F5F5F5] text-gray-500 flex-shrink-0">
                          {item.inMode === "scan" ? "扫码" : item.inMode === "tag" ? "标签" : "手动"}
                        </span>
                      </div>
                      <div className="text-[11px] text-gray-400 truncate">
                        {item.spec ? `${item.spec} · ` : ""}单价 {fmtMoney(item.price)}
                        {item.lastOperatorName ? ` · 最近 ${item.lastOperatorName}` : ""}
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <div className="text-base font-semibold" style={{ color: item.warn ? RED : "#222" }}>
                        {fmtQty(item.stockQty)}
                        <span className="ml-0.5 text-[11px] font-normal text-gray-400">{item.unit || ""}</span>
                      </div>
                      {item.warn && <div className="text-[10px]" style={{ color: RED }}>低于 {fmtQty(item.warnQty || 0)}</div>}
                    </div>
                    <Pencil className="w-3.5 h-3.5 text-gray-300 flex-shrink-0" />
                  </button>
                ))}
              </div>
            ))}
          </div>
        )}

        {tab === "inbound" && (
          <InboundPanel
            key={initialDirection}
            ledgerId={ledgerId}
            items={items}
            categories={categories}
            initialDirection={initialDirection}
            onDone={() => {
              setTab("moves");
              void utils.ledgerInventory.get.invalidate({ ledgerId });
              void utils.ledger.getTransactions.invalidate({ ledgerId });
            }}
            onNeedItems={() => {
              setEditingItem(null);
              setEditorOpen(true);
            }}
          />
        )}

        {tab === "moves" && !query.isLoading && (
          <MovesList ledgerId={ledgerId} moves={moves} canManage={!!query.data?.canManage} />
        )}
      </div>

      {editorOpen && (
        <ItemEditor
          ledgerId={ledgerId}
          categories={categories}
          item={editingItem}
          canSetWarn={!!query.data?.canManage}
          onClose={() => setEditorOpen(false)}
        />
      )}
    </div>
  );
}

function MovesList({ ledgerId, moves, canManage }: { ledgerId: number; moves: Move[]; canManage: boolean }) {
  const utils = trpc.useUtils();
  const revokeMutation = trpc.ledgerInventory.revokeMove.useMutation();
  if (moves.length === 0) {
    return <div className="py-10 text-center text-sm text-gray-400">还没有出入库记录</div>;
  }
  const handleRevoke = async (move: Move) => {
    const isOut = move.kind === "out";
    if (!window.confirm(`撤销「${move.itemName}」${isOut ? "出库" : "入库"} ${fmtQty(move.qty)}${move.unit || ""}？库存会相应${isOut ? "加回" : "减少"}${move.recordId ? "，关联的支出账目也会撤销" : ""}。`)) return;
    try {
      const result = await revokeMutation.mutateAsync({ ledgerId, moveId: move.id });
      await utils.ledgerInventory.get.invalidate({ ledgerId });
      await utils.ledger.getTransactions.invalidate({ ledgerId });
      if (result.expenseError) toast.error(result.expenseError);
      else toast.success(isOut ? "已撤销出库" : "已撤销入库");
    } catch (error: any) {
      toast.error(error?.message || "撤销失败");
    }
  };
  return (
    <div className="rounded-xl bg-white shadow-sm overflow-hidden">
      {moves.map((move) => (
        <div key={move.id} className="px-3 py-2.5 border-b border-gray-50 last:border-b-0">
          <div className="flex items-center gap-2">
            <PackagePlus className="w-4 h-4 flex-shrink-0" style={{ color: move.kind === "in" ? RED : move.kind === "out" ? GOLD : "#9E9E9E" }} />
            <span className="flex-1 min-w-0 truncate text-sm font-medium text-[#222]">{move.itemName}</span>
            <span className="text-sm font-semibold" style={{ color: move.kind === "in" ? RED : move.kind === "out" ? GOLD : "#666" }}>
              {move.kind === "adjust"
                ? `调整为 ${fmtQty(move.stockAfter)}`
                : `${move.kind === "out" ? "-" : "+"}${fmtQty(move.qty)}`}
              <span className="text-[11px] font-normal text-gray-400">{move.unit || ""}</span>
            </span>
          </div>
          <div className="mt-1 pl-6 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-gray-400">
            <span className="whitespace-nowrap">{move.createdAt || ""}</span>
            <span>· {SOURCE_LABEL[move.source] || move.source}</span>
            {move.operatorName && <span>· {move.operatorName}</span>}
            {move.kind === "in" && move.amount > 0 && <span>· {fmtMoney(move.amount)} 元</span>}
            {move.kind === "out" && move.note && <span>· {move.note}</span>}
            {move.recordId && <span>· 已记支出</span>}
            {canManage && move.kind !== "adjust" && (
              <button type="button" onClick={() => handleRevoke(move)} className="ml-auto text-gray-400 underline">
                撤销
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

/** 出入库面板：入库（扫码 / 标签 / 手动）+ 出库（领用 / 消耗，扣库存不记账） */
function InboundPanel({
  ledgerId,
  items,
  categories,
  onDone,
  onNeedItems,
  initialDirection = "in",
}: {
  ledgerId: number;
  items: Item[];
  categories: Category[];
  onDone: () => void;
  onNeedItems: () => void;
  initialDirection?: "in" | "out";
}) {
  const [direction, setDirection] = useState<"in" | "out">(initialDirection);
  const isOut = direction === "out";
  const accent = isOut ? GOLD : RED;
  const [source, setSource] = useState<"scan" | "pick">("scan");
  const [pickTag, setPickTag] = useState<string | null>(null);
  const [usedTag, setUsedTag] = useState<string | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [keyword, setKeyword] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [lastScan, setLastScan] = useState("");
  const [supplier, setSupplier] = useState("");
  const [note, setNote] = useState("");
  const [withExpense, setWithExpense] = useState(true);
  const [expenseAmount, setExpenseAmount] = useState("");
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [catTouched, setCatTouched] = useState(false);
  const lastScanRef = useRef("");
  const inboundMutation = trpc.ledgerInventory.inbound.useMutation();
  const outboundMutation = trpc.ledgerInventory.outbound.useMutation();
  const [outNote, setOutNote] = useState("");
  const resolveMutation = trpc.ledgerInventory.resolveScan.useMutation();
  const { pathOf } = buildTree(categories);

  const leafCategories = useMemo(() => {
    const ids = new Set(items.map((i) => i.categoryId).filter(Boolean));
    const all = categories
      .filter((c) => !categories.some((x) => x.parentId === c.id))
      .map((c) => ({ id: c.id, path: pathOf(c.id) }));
    return all.sort((a, b) => (ids.has(b.id) ? 1 : 0) - (ids.has(a.id) ? 1 : 0));
  }, [categories, items, pathOf]);

  // 分类默认值：优先跟随所选物品标签（标签最后一级名称 = 分类名），否则取第一个叶子分类
  useEffect(() => {
    if (catTouched) return;
    if (usedTag) {
      const leafName = usedTag.split("/").pop()?.trim();
      const leaves = categories.filter((c) => !categories.some((x) => x.parentId === c.id));
      const same = leaves.find((c) => c.name.trim() === leafName) || categories.find((c) => c.name.trim() === leafName);
      if (same) {
        if (categoryId !== same.id) setCategoryId(same.id);
        return;
      }
    }
    if (categoryId === null && leafCategories.length > 0) setCategoryId(leafCategories[0].id);
  }, [usedTag, catTouched, categories, leafCategories, categoryId]);

  const totalQty = lines.reduce((sum, l) => sum + (Number(l.qty) || 0), 0);
  const totalAmount = lines.reduce((sum, l) => sum + (Number(l.qty) || 0) * (Number(l.unitPrice) || 0), 0);
  const stockOf = (itemId: number) => Number(items.find((i) => i.id === itemId)?.stockQty) || 0;
  const outErrors = isOut
    ? lines.filter((l) => (Number(l.qty) || 0) > stockOf(l.itemId) + 0.0001).map((l) => l.name)
    : [];
  const pending = inboundMutation.isPending || outboundMutation.isPending;

  const addItem = (item: Item, via: "scan" | "tag" | "manual", qty = 1) => {
    setLines((prev) => {
      const existing = prev.find((l) => l.itemId === item.id);
      if (existing) {
        return prev.map((l) => l.itemId === item.id ? { ...l, qty: String((Number(l.qty) || 0) + qty) } : l);
      }
      return [...prev, {
        itemId: item.id,
        name: item.name,
        unit: item.unit,
        qty: String(qty),
        unitPrice: item.price > 0 ? String(item.price) : "",
      }];
    });
    if (via === "scan") setLastScan(item.name);
    else if (via === "tag" && pickTag && !usedTag) setUsedTag(pickTag);
  };

  const handleScan = async (code: string) => {
    if (code === lastScanRef.current) return;
    lastScanRef.current = code;
    try {
      const item = await resolveMutation.mutateAsync({ ledgerId, code });
      addItem(item as Item, "scan");
      setTimeout(() => { lastScanRef.current = ""; }, 1500);
    } catch (error: any) {
      lastScanRef.current = "";
      toast.error(error?.message || "未识别这个码");
    }
  };

  const tagList = useMemo(() => {
    const map = new Map<string, Item[]>();
    for (const item of items) {
      const key = item.categoryPath || pathOf(item.categoryId);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(item);
    }
    return Array.from(map.entries());
  }, [items, pathOf]);

  const pickItems = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return items.filter((i) => {
      if (pickTag) {
        const key = i.categoryPath || pathOf(i.categoryId);
        if (key !== pickTag) return false;
      }
      if (!kw) return true;
      return `${i.name} ${i.spec || ""}`.toLowerCase().includes(kw);
    });
  }, [items, keyword, pickTag, pathOf]);

  const submit = async () => {
    const payloadLines = lines
      .map((l) => ({ itemId: l.itemId, qty: Number(l.qty), unitPrice: l.unitPrice === "" ? null : Number(l.unitPrice) }))
      .filter((l) => l.qty > 0);
    if (payloadLines.length === 0) {
      toast.error(isOut ? "请先添加出库物品" : "请先添加入库物品");
      return;
    }
    if (isOut) {
      if (outErrors.length > 0) {
        toast.error(`${outErrors.join("、")} 数量超过现有库存`);
        return;
      }
      try {
        const result = await outboundMutation.mutateAsync({
          ledgerId,
          items: payloadLines.map((l) => ({ itemId: l.itemId, qty: l.qty })),
          note: outNote.trim() || null,
        });
        toast.success(`已出库 ${fmtQty(result.totalQty)} 件`);
        setLines([]);
        setOutNote("");
        setLastScan("");
        setUsedTag(null);
        setPickTag(null);
        onDone();
      } catch (error: any) {
        toast.error(error?.message || "出库失败");
      }
      return;
    }
    try {
      const result = await inboundMutation.mutateAsync({
        ledgerId,
        items: payloadLines,
        source: source === "scan" ? "scan" : (usedTag ? "tag" : "manual"),
        tag: usedTag,
        supplier: supplier.trim() || null,
        note: note.trim() || null,
        expense: withExpense
          ? {
            enabled: true,
            categoryId,
            amount: expenseAmount.trim() !== "" ? Number(expenseAmount) : totalAmount,
            description: null,
          }
          : { enabled: false },
      });
      if (result.expenseError) toast.error(result.expenseError);
      else toast.success(`已入库 ${fmtQty(result.totalQty)} 件${result.recordId ? "，已记支出" : ""}`);
      setLines([]);
      setSupplier("");
      setNote("");
      setExpenseAmount("");
      setLastScan("");
      setUsedTag(null);
      setPickTag(null);
      setCategoryId(null);
      setCatTouched(false);
      onDone();
    } catch (error: any) {
      toast.error(error?.message || "入库失败");
    }
  };

  if (items.length === 0) {
    return (
      <div className="rounded-xl bg-white p-5 shadow-sm text-center">
        <p className="text-sm text-gray-500">还没有物品可以入库</p>
        <button type="button" onClick={onNeedItems} className="mt-3 h-10 px-5 rounded-lg text-sm font-semibold text-white" style={{ background: RED }}>
          添加物品
        </button>
      </div>
    );
  }

  const dirTabs = (
    <div className="grid grid-cols-2 rounded-xl bg-white p-1 shadow-sm">
      {([
        ["in", "入库", "进货、补货，库存增加"],
        ["out", "出库", "领用、消耗，库存减少"],
      ] as const).map(([key, label, hint]) => (
        <button
          key={key}
          type="button"
          onClick={() => setDirection(key)}
          className="py-1.5 rounded-lg flex flex-col items-center leading-tight"
          style={direction === key
            ? { background: key === "out" ? GOLD : RED, color: "#fff" }
            : { color: "#666" }}
        >
          <span className="text-sm font-semibold">{label}</span>
          <span className="text-[10px] opacity-80">{hint}</span>
        </button>
      ))}
    </div>
  );

  const sourceTabs = (
    <div className="grid grid-cols-2 gap-2">
      {([
        ["scan", isOut ? "扫码出库" : "扫码入库", ScanLine],
        ["pick", isOut ? "选物品出库" : "选物品入库", Tags],
      ] as const).map(([key, label, Icon]) => (
        <button
          key={key}
          type="button"
          onClick={() => setSource(key)}
          className="h-12 rounded-lg flex flex-col items-center justify-center gap-0.5 border"
          style={source === key
            ? (isOut ? { borderColor: GOLD, background: "rgba(184,137,43,0.07)", color: GOLD } : { borderColor: RED, background: "rgba(211,47,47,0.05)", color: RED })
            : { borderColor: "#EEE", background: "#fff", color: "#666" }}
        >
          <Icon className="w-4 h-4" />
          <span className="text-[11px] font-medium">{label}</span>
        </button>
      ))}
    </div>
  );

  return (
    <div className="space-y-3">
      {dirTabs}
      {sourceTabs}

      {source === "scan" && (
        <div className="rounded-xl bg-white overflow-hidden shadow-sm">
          <Suspense fallback={<div className="p-6 text-center text-sm text-gray-400">正在加载扫码...</div>}>
            <CameraScanner
              active={scanning}
              onStart={() => setScanning(true)}
              onStop={() => setScanning(false)}
              onDetected={handleScan}
              startLabel={isOut ? "打开手机相机出库" : "打开手机相机入库"}
              brandTitle={isOut ? "扫码出库" : "扫码入库"}
              brandSubtitle={scanning ? (lastScan ? `已识别：${lastScan}` : "对准物品二维码或条码") : "点击下方按钮开始"}
            />
          </Suspense>
          <div className="px-3 pb-3 text-[11px] leading-4 text-gray-400">
            扫物品的专属二维码或厂家条码，识别后自动加入下方清单；未识别的码请到“库存”里给物品绑定。
          </div>
        </div>
      )}

      {source === "pick" && (
        <div className="rounded-xl bg-white p-3 shadow-sm space-y-2">
          <div className="flex items-center gap-2 h-9 rounded-lg bg-[#F6F6F6] px-3">
            <Search className="w-4 h-4 text-gray-400" />
            <input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="搜索物品名称" className="flex-1 bg-transparent text-sm outline-none" />
          </div>
          {tagList.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPickTag(null)}
                className="px-2.5 py-1 rounded-full text-xs"
                style={pickTag === null ? { background: RED, color: "#fff" } : { background: "#F5F5F5", color: "#555" }}
              >
                全部
              </button>
              {tagList.map(([tag, tagItems]) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setPickTag(pickTag === tag ? null : tag)}
                  className="px-2.5 py-1 rounded-full text-xs"
                  style={pickTag === tag ? { background: RED, color: "#fff" } : { background: "#F5F5F5", color: "#555" }}
                >
                  {tag}
                  <span className="ml-1 opacity-70">{tagItems.length}</span>
                </button>
              ))}
            </div>
          )}
          <div className="space-y-1 max-h-80 overflow-y-auto">
            {pickItems.map((item) => (
              <ItemPickRow key={item.id} item={item} line={lines.find((l) => l.itemId === item.id)} onAdd={() => addItem(item, pickTag ? "tag" : "manual")} />
            ))}
            {pickItems.length === 0 && <p className="py-4 text-center text-xs text-gray-400">没有找到匹配的物品，请先在“库存”里添加物品</p>}
          </div>
        </div>
      )}

      {lines.length > 0 && (
        <div className="rounded-xl bg-white p-3 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold text-[#222]">本次{isOut ? "出库" : "入库"}清单</span>
            <span className="text-xs" style={{ color: accent }}>
              {fmtQty(totalQty)} 件{isOut ? "" : ` / ${fmtMoney(totalAmount)} 元`}
            </span>
          </div>
          <div className="mt-2 divide-y divide-gray-100">
            {lines.map((line) => (
              <div key={line.itemId} className="py-2 flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <div className="truncate text-sm text-[#222]">{line.name}</div>
                  {isOut ? (
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-gray-400">
                      <span className="w-14">出库</span>
                      <div className="w-16">
                        {numField(line.qty, (v) => setLines(lines.map((l) => l.itemId === line.itemId ? { ...l, qty: v } : l)), "0")}
                      </div>
                      <span className="w-6">{line.unit || ""}</span>
                      <span className={outErrors.includes(line.name) ? "font-medium" : ""} style={outErrors.includes(line.name) ? { color: RED } : undefined}>
                        {outErrors.includes(line.name)
                          ? `超出，现有 ${fmtQty(stockOf(line.itemId))}${line.unit || ""}`
                          : `现有 ${fmtQty(stockOf(line.itemId))}${line.unit || ""}`}
                      </span>
                    </div>
                  ) : (
                    <div className="mt-1 flex items-center gap-1.5 text-[11px] text-gray-400">
                      <span className="w-14">数量</span>
                      <div className="w-16">
                        {numField(line.qty, (v) => setLines(lines.map((l) => l.itemId === line.itemId ? { ...l, qty: v } : l)), "0")}
                      </div>
                      <span className="w-6">{line.unit || ""}</span>
                      <span className="w-8 text-right">单价</span>
                      <div className="w-20">
                        {numField(line.unitPrice, (v) => setLines(lines.map((l) => l.itemId === line.itemId ? { ...l, unitPrice: v } : l)), "0.00", 2)}
                      </div>
                    </div>
                  )}
                </div>
                <button type="button" aria-label="移除" onClick={() => setLines(lines.filter((l) => l.itemId !== line.itemId))} className="p-1.5 text-gray-300">
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {lines.length > 0 && isOut && (
        <div className="rounded-xl bg-white p-3 shadow-sm space-y-3">
          <input value={outNote} onChange={(e) => setOutNote(e.target.value)} placeholder="用途（选填），如：前台领用、赠品" className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#B8892B]" />
          <p className="text-[11px] leading-4 text-gray-400">出库只扣库存、记一笔出库流水，不会生成账本收支。</p>
          <button
            type="button"
            onClick={submit}
            disabled={pending}
            className="h-11 w-full rounded-xl text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: GOLD }}
          >
            {pending ? "提交中..." : `确认出库 ${fmtQty(totalQty)} 件`}
          </button>
        </div>
      )}

      {lines.length > 0 && !isOut && (
        <div className="rounded-xl bg-white p-3 shadow-sm space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <input value={supplier} onChange={(e) => setSupplier(e.target.value)} placeholder="供应商（选填）" className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]" />
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="备注（选填）" className="h-10 w-full rounded-lg border border-gray-200 px-3 text-sm outline-none focus:border-[#D32F2F]" />
          </div>
          <button type="button" onClick={() => setWithExpense(!withExpense)} className="flex items-center justify-between w-full">
            <span className="text-sm text-[#222]">同时记一笔支出</span>
            <span className="relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full" style={{ background: withExpense ? RED : "#D5D5D5" }}>
              <span className="inline-block h-5 w-5 rounded-full bg-white shadow transition-transform" style={{ transform: withExpense ? "translateX(22px)" : "translateX(2px)" }} />
            </span>
          </button>
          {withExpense && (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-gray-500 w-12 flex-shrink-0">实付</span>
                <div className="flex-1">
                  {numField(expenseAmount, setExpenseAmount, fmtMoney(totalAmount), 2)}
                </div>
                <span className="text-xs text-gray-400">元</span>
              </div>
              {leafCategories.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500 w-12 flex-shrink-0">分类</span>
                  <div className="relative flex-1">
                    <select
                      value={categoryId || ""}
                      onChange={(e) => { setCatTouched(true); setCategoryId(Number(e.target.value) || null); }}
                      className="h-10 w-full appearance-none rounded-lg border border-gray-200 px-3 pr-8 text-sm outline-none bg-white"
                    >
                      {leafCategories.map((c) => (
                        <option key={c.id} value={c.id}>{c.path}</option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-gray-400 absolute right-2.5 top-3 pointer-events-none" />
                  </div>
                </div>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={submit}
            disabled={inboundMutation.isPending}
            className="h-11 w-full rounded-xl text-sm font-semibold text-white disabled:opacity-60"
            style={{ background: RED }}
          >
            {inboundMutation.isPending ? "提交中..." : `确认入库 ${fmtQty(totalQty)} 件`}
          </button>
        </div>
      )}
    </div>
  );
}

function ItemPickRow({ item, line, onAdd }: { item: Item; line?: Line; onAdd: () => void }) {
  return (
    <button type="button" onClick={onAdd} className="w-full py-2 flex items-center justify-between gap-2 text-left active:bg-gray-50">
      <span className="min-w-0">
        <span className="block truncate text-sm text-[#222]">{item.name}</span>
        <span className="block text-[11px] text-gray-400">现有 {fmtQty(item.stockQty)}{item.unit || ""}{item.spec ? ` · ${item.spec}` : ""}</span>
      </span>
      <span className="flex-shrink-0 text-xs font-medium px-2.5 py-1 rounded-full" style={line ? { background: "rgba(211,47,47,0.08)", color: RED } : { background: "#F5F5F5", color: "#666" }}>
        {line ? `${line.qty}${item.unit || ""}，再点 +1` : "加入"}
      </span>
    </button>
  );
}
