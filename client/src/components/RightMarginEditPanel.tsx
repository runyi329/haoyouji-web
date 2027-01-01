import { useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { TagMarginStockSaleEditor } from "@/components/TagMarginStockSaleEditor";
import { formatTagMarginStockQuoteUpdatedAt } from "@shared/tag-margin-assets";
import { CRYPTO_COINS, emptyCurrencyMargin, emptyStockMargin, type RightMarginEdit } from "@/components/rightMarginEditModel";

type StockSuggestion = {
  symbol: string;
  code: string;
  name: string;
  latestPrice?: number;
  latestPriceDate?: string;
  latestPriceUpdatedAt?: string;
};

type Props = {
  initialEntries: RightMarginEdit[];
  saving: boolean;
  onCancel: () => void;
  onSave: (entries: RightMarginEdit[]) => void;
};

// 右侧保证金编辑面板：编辑状态收在本组件内部，打字/增删行只重渲染本面板，
// 不再带动整页标签列表重渲染（手机上原本每次按键约 0.4 秒）。
export default function RightMarginEditPanel({ initialEntries, saving, onCancel, onSave }: Props) {
  const [entries, setEntries] = useState<RightMarginEdit[]>(() => initialEntries.map((entry) => ({ ...entry })));
  const [lookupRow, setLookupRow] = useState<number | null>(null);
  const [lookupInput, setLookupInput] = useState('');
  const [lookupQuery, setLookupQuery] = useState('');

  useEffect(() => {
    if (lookupRow === null || lookupInput.trim().length < 2) {
      setLookupQuery('');
      return;
    }
    const timer = window.setTimeout(() => setLookupQuery(lookupInput.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [lookupRow, lookupInput]);

  const lookupResult = (trpc as any).searchManualAshareStocks.useQuery(
    { query: lookupQuery || 'xx' },
    { enabled: lookupRow !== null && lookupQuery.length >= 2, staleTime: 60_000 },
  );
  const suggestions = ((lookupResult.data as any)?.results ?? []) as StockSuggestion[];

  const updateEntry = (index: number, patch: Partial<RightMarginEdit>) => {
    setEntries((items) => items.map((entry, entryIndex) => entryIndex === index ? { ...entry, ...patch } : entry));
  };

  const selectStock = (index: number, suggestion: StockSuggestion) => {
    const previous = entries[index];
    if (previous?.code && previous.code !== suggestion.code && (previous.purchasePrice.trim() || previous.sales.length)) {
      toast.error('这档已有买入价或卖出记录，请新增股票条目，避免把成交数据套到另一股票');
      return;
    }
    updateEntry(index, {
      symbol: suggestion.symbol,
      code: suggestion.code,
      name: suggestion.name,
      referencePrice: Number(suggestion.latestPrice) > 0 ? String(suggestion.latestPrice) : '',
      priceDate: suggestion.latestPriceDate || '',
      priceUpdatedAt: suggestion.latestPriceUpdatedAt || '',
    });
    setLookupRow(null);
    setLookupInput('');
    setLookupQuery('');
  };

  // 六码和唯一候选直接回填；有多个候选时保留列表供管理员确认。
  useEffect(() => {
    if (lookupRow === null || lookupResult.isFetching) return;
    const typedCode = lookupInput.trim().toUpperCase()
      .replace(/^(?:SH|SZ|BJ)[._-]?/, '')
      .replace(/[._-]?(?:SH|SZ|BJ)$/, '');
    const exactSuggestion = /^\d{6}$/.test(typedCode)
      ? suggestions.find((suggestion) => suggestion.code === typedCode)
      : undefined;
    const onlySuggestion = suggestions.length === 1 ? suggestions[0] : undefined;
    const suggestion = exactSuggestion || onlySuggestion;
    if (suggestion) selectStock(lookupRow, suggestion);
  }, [lookupRow, lookupInput, suggestions, lookupResult.isFetching]);

  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <div className="space-y-3 mb-3">
        {entries.map((entry, idx) => (
          <div key={idx} className="rounded-xl p-2.5" style={{ backgroundColor: '#F0F4FF', border: '1px solid #DBEAFE' }}>
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex gap-1 rounded-lg p-0.5" style={{ backgroundColor: '#E0E7FF' }}>
                {([['currency', '数字币 / 人民币'], ['stock', '股票']] as const).map(([assetType, label]) => (
                  <button key={assetType} type="button" onClick={() => {
                    if (entry.assetType === assetType) return;
                    // 资产类别不是互斥的“转换”：从股票点“数字币 / 人民币”或反向点击时，
                    // 在当前行后插入新资产，保留已有担保物，避免用户误操作覆盖整笔股票。
                    setEntries((items) => [
                      ...items.slice(0, idx + 1),
                      assetType === 'stock' ? emptyStockMargin(entry.date || undefined) : emptyCurrencyMargin(entry.date || undefined),
                      ...items.slice(idx + 1),
                    ]);
                  }}
                    disabled={entry.assetType === assetType}
                    title={entry.assetType === assetType ? `当前为${label}` : `新增一项${label}`}
                    className="px-2 py-1 rounded-md text-[11px] font-semibold"
                    style={{ backgroundColor: entry.assetType === assetType ? '#2563EB' : 'transparent', color: entry.assetType === assetType ? '#FFFFFF' : '#475569', cursor: entry.assetType === assetType ? 'default' : 'pointer' }}>
                    {entry.assetType === assetType ? label : `+ 添加${label}`}
                  </button>
                ))}
              </div>
              <button onClick={() => setEntries((items) => items.filter((_, itemIndex) => itemIndex !== idx))} className="w-7 h-7 flex items-center justify-center rounded-full flex-shrink-0" style={{ backgroundColor: '#FFF5F5' }} title="删除">
                <X className="w-3 h-3 text-red-400" />
              </button>
            </div>
            {entry.assetType === 'currency' ? (
              <>
                <div className="flex gap-1 flex-wrap mb-2">
                  {CRYPTO_COINS.map((coin) => (
                    <button key={coin} type="button" onClick={() => updateEntry(idx, { coin })} className="px-2 py-1 rounded-lg text-xs font-medium"
                      style={{ backgroundColor: (entry.coin || 'ETH') === coin ? '#2563eb' : '#FFFFFF', color: (entry.coin || 'ETH') === coin ? '#FFFFFF' : '#374151' }}>{coin}</button>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" aria-label="切换正负" onClick={() => updateEntry(idx, { amount: entry.amount?.startsWith('-') ? entry.amount.slice(1) : `-${entry.amount || ''}` })} className="shrink-0 h-9 w-9 rounded-lg border text-sm font-bold text-gray-700 active:bg-gray-100" style={{ borderColor: '#BFDBFE', backgroundColor: '#FFFFFF' }}>±</button>
                  <input type="number" inputMode="decimal" value={entry.amount} onChange={(event) => updateEntry(idx, { amount: event.target.value })} placeholder="金额（可为负数）" className="flex-1 min-w-0 text-sm border rounded-lg px-2 py-1.5 outline-none" style={{ borderColor: '#BFDBFE', backgroundColor: '#FFFFFF' }} />
                  <input type="date" value={entry.date || today} onChange={(event) => updateEntry(idx, { date: event.target.value })} className="flex-1 min-w-0 text-xs border rounded-lg px-2 py-1.5 outline-none" style={{ borderColor: '#BFDBFE', backgroundColor: '#FFFFFF', WebkitAppearance: 'none' }} />
                </div>
              </>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <input value={entry.name} onFocus={() => { setLookupRow(idx); setLookupInput(entry.name); }} onChange={(event) => { updateEntry(idx, { name: event.target.value }); setLookupRow(idx); setLookupInput(event.target.value); }} placeholder="股票名称 / 拼音简称" className="min-w-0 text-xs border rounded-lg px-2 py-1.5 outline-none" style={{ borderColor: '#BFDBFE', backgroundColor: '#FFFFFF' }} />
                  <input value={entry.symbol} onFocus={() => { setLookupRow(idx); setLookupInput(entry.symbol); }} onChange={(event) => { const symbol = event.target.value.toUpperCase(); updateEntry(idx, { symbol }); setLookupRow(idx); setLookupInput(symbol); }} placeholder="A 股六码，如 600519" className="min-w-0 text-xs border rounded-lg px-2 py-1.5 outline-none uppercase" style={{ borderColor: '#BFDBFE', backgroundColor: '#FFFFFF' }} />
                </div>
                {lookupRow === idx && (
                  <div className="mt-1.5 rounded-lg border p-1.5" style={{ borderColor: '#C7D2FE', backgroundColor: '#FFFFFF' }}>
                    <div className="px-1 pb-1 text-[10px] text-blue-500">输入 A 股六码、名称或拼音简称后校验；选中后将带入最新参考价。</div>
                    {lookupResult.isFetching && <div className="px-1 py-1 text-xs text-blue-500">正在检索 A 股…</div>}
                    {!lookupResult.isFetching && lookupQuery.length >= 2 && suggestions.length === 0 && <div className="px-1 py-1 text-xs text-slate-500">未找到可验证的沪深北 A 股，请检查名称、拼音或六码代码。</div>}
                    {suggestions.map((suggestion) => <button key={suggestion.symbol} type="button" onClick={() => selectStock(idx, suggestion)} className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-1.5 text-left text-xs hover:bg-blue-50"><span className="min-w-0 truncate font-semibold text-blue-900">{suggestion.name}</span><span className="shrink-0 font-mono text-blue-700">{suggestion.code}</span><span className="shrink-0 tabular-nums text-blue-600">{Number(suggestion.latestPrice) > 0 ? `¥${Number(suggestion.latestPrice).toLocaleString()}` : '最新价暂缺'}</span></button>)}
                  </div>
                )}
                <div className="grid grid-cols-2 gap-2 mt-1.5">
                  <input aria-label="原持股数（保留）" type="number" inputMode="decimal" min="0" step="any" value={entry.quantity} onChange={(event) => updateEntry(idx, { quantity: event.target.value })} placeholder="原持股数（保留）" className="min-w-0 text-xs border rounded-lg px-2 py-1.5 outline-none" style={{ borderColor: '#BFDBFE', backgroundColor: '#FFFFFF' }} />
                  <input type="date" value={entry.date || today} onChange={(event) => updateEntry(idx, { date: event.target.value })} className="min-w-0 text-xs border rounded-lg px-2 py-1.5 outline-none" style={{ borderColor: '#BFDBFE', backgroundColor: '#FFFFFF', WebkitAppearance: 'none' }} />
                </div>
                <div className="mt-1.5 rounded-lg px-2 py-1.5 text-[11px]" style={{ backgroundColor: '#EFF6FF', color: '#1D4ED8' }}>
                  当前参考价：{entry.referencePrice ? `¥${Number(entry.referencePrice).toLocaleString('zh-CN', { maximumFractionDigits: 3 })}` : '选择股票后自动带入'}{formatTagMarginStockQuoteUpdatedAt(entry.priceUpdatedAt) ? ` · 更新于 ${formatTagMarginStockQuoteUpdatedAt(entry.priceUpdatedAt)}` : ''}；保存后将自动同步最新参考价。
                </div>
                <TagMarginStockSaleEditor quantity={entry.quantity} purchasePrice={entry.purchasePrice} sales={entry.sales}
                  onChange={(patch) => updateEntry(idx, patch)} />
              </>
            )}
            <textarea value={entry.label || ''} onChange={(event) => updateEntry(idx, { label: event.target.value })} placeholder="备注（可输入多行）" rows={2} className="w-full mt-1.5 text-sm border rounded-lg px-2 py-1.5 outline-none resize-none" style={{ borderColor: '#BFDBFE', backgroundColor: '#FFFFFF', lineHeight: '1.5' }} />
          </div>
        ))}
        <div className="flex items-center gap-3 mt-1">
          <button type="button" onClick={() => setEntries((items) => [...items, emptyCurrencyMargin()])} className="flex items-center gap-1 text-xs text-blue-500"><Plus className="w-3 h-3" />添加数字币 / 人民币</button>
          <button type="button" onClick={() => setEntries((items) => [...items, emptyStockMargin()])} className="flex items-center gap-1 text-xs text-blue-600"><Plus className="w-3 h-3" />添加股票</button>
        </div>
      </div>
      <div className="flex gap-2">
        <button
          onClick={onCancel}
          className="flex-1 py-2 rounded-xl border text-sm text-gray-600 font-medium"
          style={{ borderColor: "#E5E7EB" }}
        >
          取消
        </button>
        <button
          onClick={() => onSave(entries)}
          disabled={saving}
          className="flex-1 py-2 rounded-xl text-white text-sm font-bold"
          style={{
            background: "linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)",
            opacity: saving ? 0.7 : 1,
          }}
        >
          {saving ? "保存中..." : "确认保存"}
        </button>
      </div>
    </>
  );
}
