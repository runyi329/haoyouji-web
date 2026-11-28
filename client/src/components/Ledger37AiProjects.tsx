import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import Ledger37R1SortHeader from '@/components/Ledger37R1SortHeader';
import { nextR1TableSort, sortR1TableRows, type R1TableSort } from '@/lib/ledger37-r1-table-sort';
import type { Ledger37AiProjectStatsResult, Ledger37AiProjectStatsRow } from '@shared/ledger37-ai-project-stats';
import { aiProjectInitialValueCny, sumAiProjectInitialValuesCny, type AiProjectCnyRates } from '@shared/ledger37-ai-project-cny';
import { aiProjectCurrencyText, aiProjectMarketLabel, aiProjectMoneyText, aiProjectPreciseText, aiProjectStockTitle, aiProjectValueBarMax, aiProjectValueBarPercent } from '@/lib/ledger37-ai-project-display';
import { groupAiProjectRows, type AiProjectCalculationMode } from '@/lib/ledger37-ai-project-grouping';

const EMPTY_RATES: AiProjectCnyRates = {};
export default function Ledger37AiProjects({ data, isPending, errorMessage, onRetry, rates = EMPTY_RATES, fxIsFetching = false }: {
  data?: Ledger37AiProjectStatsResult;
  isPending: boolean;
  errorMessage?: string;
  onRetry: () => void;
  rates?: AiProjectCnyRates;
  fxIsFetching?: boolean;
}) {
  const [scope, setScope] = useState<'active' | 'closed'>('active');
  const [calculationMode, setCalculationMode] = useState<AiProjectCalculationMode>('merged');
  const [tableSort, setTableSort] = useState<R1TableSort | undefined>(undefined);
  const sortTable = (field: string) => setTableSort(previous => nextR1TableSort(previous, field, field === 'name'));
  const rows = data?.rows ?? [];
  // Totals always use the original evidence; changing the display never changes the sum.
  const totals = useMemo(() => sumAiProjectInitialValuesCny(data?.rows ?? [], rates, scope), [data, rates, scope]);
  const activeGroups = useMemo(() => groupAiProjectRows(data?.rows ?? [], rates, 'active', calculationMode), [data, rates, calculationMode]);
  const closedGroups = useMemo(() => groupAiProjectRows(data?.rows ?? [], rates, 'closed', calculationMode), [data, rates, calculationMode]);
  const groups = scope === 'active' ? activeGroups : closedGroups;
  const visible = useMemo(() => sortR1TableRows(groups, tableSort, (group, field) => field === 'name' ? aiProjectStockTitle(group.row) : field === 'price' ? group.buyPrice : field === 'quantity' ? group.initialQuantity : group.initialValueCny, ['name']), [groups, tableSort]);
  const valueBarMaximum = aiProjectValueBarMax(visible.map(group => group.initialValueCny));
  const batchDetail = (row: Ledger37AiProjectStatsRow, isGroupedBatch = false) => <div key={`${row.categoryId}:${row.lotId}`} data-ai-batch-id={isGroupedBatch ? row.lotId : undefined} className={isGroupedBatch ? 'border-t border-[#E7E1D9] py-1.5 first:border-t-0 first:pt-0' : undefined}>
    {isGroupedBatch && <div className="mb-0.5 flex items-center justify-between gap-2 font-medium text-[#6F6053]"><span>No.{row.lotId} · {row.projectName}</span><span>{row.openedDate ?? '日期未记录'}</span></div>}
    <div className="grid grid-cols-2 gap-x-3"><span>{isGroupedBatch ? `买入价 ${aiProjectPreciseText(row.buyPrice)} ${aiProjectCurrencyText(row.currency)}` : `${row.projectName} · ${row.displaySymbol}`}</span><span className="text-right">{isGroupedBatch ? `初始市值 ${aiProjectMoneyText(aiProjectInitialValueCny(row, rates))} 元` : `买入 ${row.openedDate ?? '未记录'}`}</span><span>买入数量 {aiProjectPreciseText(row.initialQuantity)} {row.quantityUnit ?? ''}</span><span className="text-right">剩余 {aiProjectPreciseText(row.remainingQuantity)} {row.quantityUnit ?? ''}</span></div>
    {row.currency !== 'CNY' && <div>原币初始市值 {aiProjectMoneyText(row.initialMarketValue)} {aiProjectCurrencyText(row.currency)}{row.currency && rates[row.currency] ? ` · 汇率 ${aiProjectPreciseText(rates[row.currency]!.rate)}` : ''}</div>}
    {row.note && <p className="break-words">备注：{row.note}</p>}{row.notice && <p className="text-[#9B7661]">{row.notice}</p>}
  </div>;
  return <section className="mx-3" data-testid="ai-project-stats" data-ai-calculation-mode={calculationMode}>
    <div role="tablist" aria-label="AI项目持仓状态" className="mb-2 flex rounded-lg border border-[#E5E0D9] bg-[#EBE7E2] p-1">
      {([['active', '进行中', activeGroups], ['closed', '已结束', closedGroups]] as const).map(([key, title, groups]) => <button key={key} type="button" role="tab" aria-selected={scope === key} onClick={() => setScope(key)} className={`flex-1 rounded-md py-2 text-xs ${scope === key ? 'bg-white font-semibold text-[#A74D40] shadow-sm' : 'text-[#93857B]'}`}>{title}（{groups.filter(group => group.row.status === key).length}）</button>)}
    </div>
    <div className="mb-2 flex items-center justify-between gap-2">
      <div role="tablist" aria-label="AI项目计算方式" className="flex rounded-md border border-[#E5E0D9] bg-[#F3F0EB] p-0.5">
        {([['merged', '合并计算'], ['split', '分开计算']] as const).map(([key, title]) => <button key={key} type="button" role="tab" aria-selected={calculationMode === key} onClick={() => setCalculationMode(key)} className={`rounded px-3 py-1.5 text-[10px] ${calculationMode === key ? 'bg-white font-medium text-[#A74D40] shadow-sm' : 'text-[#93857B]'}`}>{title}</button>)}
      </div>
      <span className="text-[9px] text-[#A2968B]">{rows.filter(row => row.status === scope).length} 笔买入记录</span>
    </div>
    <div data-ai-project-table className="overflow-hidden rounded-lg border border-[#E5E0D9] bg-white">
      <div className="grid grid-cols-[1.2fr_.85fr_.7fr_1.05fr] gap-1 border-b border-[#E8E4DF] bg-[#F9F7F4] px-2.5 py-2 text-[10px] text-[#9A8777]"><Ledger37R1SortHeader field="name" sort={tableSort} onSort={sortTable}>股票 / 编号</Ledger37R1SortHeader><Ledger37R1SortHeader field="price" sort={tableSort} onSort={sortTable} className="text-right">{calculationMode === 'merged' ? '买入均价' : '买入价'}</Ledger37R1SortHeader><Ledger37R1SortHeader field="quantity" sort={tableSort} onSort={sortTable} className="text-right">数量</Ledger37R1SortHeader><Ledger37R1SortHeader field="value" sort={tableSort} onSort={sortTable} className="text-right">初始市值（元）</Ledger37R1SortHeader></div>
      {errorMessage ? <div className="px-4 py-8 text-center text-xs text-gray-500"><p>{errorMessage}</p><button type="button" onClick={onRetry} className="mt-3 text-[#A74D40]">重新读取</button></div> : isPending ? <div className="py-10 text-center text-xs text-gray-400">正在读取AI项目…</div> : <>
        {visible.length === 0 && <div className="py-10 text-center text-xs text-gray-400">暂无{scope === 'active' ? '进行中' : '已结束'}项目</div>}
        {visible.map(group => {
          const { row } = group;
          const combined = group.lots.length > 1;
          const valueCny = group.initialValueCny;
          const valueBarPercent = aiProjectValueBarPercent(valueCny, valueBarMaximum);
          const marketLabel = aiProjectMarketLabel(row);
          const missingFx = (row.currency === 'USD' || row.currency === 'USDT') && row.status !== 'pending' && !rates[row.currency];
          return <details key={`${calculationMode}:${group.key}`} data-ai-lot-id={combined ? undefined : row.lotId} data-ai-group-key={group.key} data-ai-group-lots={group.lots.map(lot => lot.lotId).join(',')} data-ai-group-count={group.lots.length} className={`border-b border-[#F0EDE9] ${scope === 'closed' ? 'bg-[#FAF9F7]' : ''}`}>
          <summary className="grid cursor-pointer list-none grid-cols-[1.2fr_.85fr_.7fr_1.05fr] items-center gap-1 px-2.5 py-2 [&::-webkit-details-marker]:hidden">
            <div className="min-w-0"><div className="flex items-center gap-1 text-[11px] font-medium text-[#48413C]"><span data-ai-stock-name className="min-w-0 truncate">{aiProjectStockTitle(row)}</span>{marketLabel && <span data-ai-market={marketLabel} className="shrink-0 rounded border border-[#E6E0D8] bg-[#F3F0EB] px-0.5 text-[8px] font-normal leading-3 text-[#968573]">{marketLabel}</span>}</div><div className="mt-0.5 flex items-center gap-0.5 text-[9px] text-gray-400"><span className="min-w-0 truncate">{combined ? `合并 ${group.lots.length} 笔` : `No.${row.lotId} · ${row.openedDate?.slice(5).replace('-', '/') ?? '日期未记录'}`}</span><ChevronDown size={9} className="shrink-0" /></div></div>
            <div className="min-w-0 text-right"><div className="break-all font-mono text-[10px] text-[#62584F]">{aiProjectPreciseText(group.buyPrice)}</div><div className="mt-0.5 text-[9px] text-gray-400">{aiProjectCurrencyText(row.currency)}</div></div>
            <div className="min-w-0 text-right"><div className="break-all font-mono text-[10px] text-[#62584F]">{aiProjectPreciseText(group.initialQuantity)}</div><div className="mt-0.5 text-[9px] text-gray-400">{row.quantityUnit ?? '—'}</div></div>
            <div className="min-w-0 text-right" data-ai-initial-cny><div className="break-all font-mono text-[11px] font-medium text-[#48413C]">{aiProjectMoneyText(valueCny)}</div><div className="mt-0.5 text-[9px] text-gray-400">{row.status === 'pending' ? '待核验' : missingFx ? fxIsFetching ? '换算中' : '汇率暂缺' : valueCny === null ? '待核验' : '元'}</div>{valueBarPercent !== null && <div data-ai-value-bar role="meter" aria-label={`${aiProjectStockTitle(row)}初始市值比较条`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={valueBarPercent} aria-valuetext={`${aiProjectMoneyText(valueCny)}元，当前列表最大值的${valueBarPercent}%`} title="当前列表最大初始市值为满格，越长表示金额越大" className="pointer-events-none relative mt-1 h-1 w-full overflow-hidden rounded-full bg-[#EEE8E1]"><div data-ai-value-bar-fill className="absolute inset-y-0 right-0 rounded-full bg-[#B49A80]" style={{ width: `${valueBarPercent}%` }} /></div>}</div>
          </summary>
          <div className="border-t border-[#EFEAE4] bg-[#F8F6F3] px-3 py-2 text-[10px] leading-5 text-[#85766B]">
            {combined ? <><p className="pb-1 text-[9px] text-[#9A8777]">买入均价按原始数量加权；初始市值为以下各笔之和。</p>{group.lots.map(lot => batchDetail(lot, true))}</> : batchDetail(row)}
          </div>
        </details>;})}
        {visible.length > 0 && <div className="border-t border-[#E8E4DF] bg-[#F9F7F4] px-3 py-3" data-testid="ai-project-totals">
          <div className="flex items-center justify-between gap-3 text-[11px]"><span className="text-[#9A8777]">{totals.complete ? '合计' : '已核验小计'}</span><span className="break-all text-right font-mono font-medium text-[#62584F]">{aiProjectMoneyText(totals.total ?? totals.knownSubtotal)} <span className="text-[9px] font-normal text-gray-400">元</span></span></div>
          {totals.pendingCount > 0 && <p className="pt-1 text-[10px] leading-4 text-[#9B7661]">{totals.pendingCount} 笔数据或汇率{fxIsFetching ? '读取中' : '待核验'}，未计入小计。</p>}
        </div>}
      </>}
    </div>
    <p className="px-1 pt-3 text-[10px] leading-5 text-gray-400">初始市值＝买入价 × 原始买入数量，不含手续费；外币按当前参考汇率折合人民币，不改动历史结算。</p>
  </section>;
}
