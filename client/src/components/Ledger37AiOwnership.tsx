import React, { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { UserAvatar } from '@/components/UserAvatar';
import Ledger37R1SortHeader from '@/components/Ledger37R1SortHeader';
import { nextR1TableSort, sortR1TableRows, type R1TableSort } from '@/lib/ledger37-r1-table-sort';
import type { Ledger37AiProjectOwnershipResult, Ledger37AiProjectOwnershipRow } from '@shared/ledger37-ai-project-ownership';
import type { Ledger37AiProjectStatsRow } from '@shared/ledger37-ai-project-stats';
import { aiProjectInitialValueCny, type AiProjectCnyRates } from '@shared/ledger37-ai-project-cny';
import { aiProjectCurrencyText, aiProjectMarketLabel, aiProjectMoneyText, aiProjectPreciseText, aiProjectStockTitle, aiProjectValueBarMax, aiProjectValueBarPercent } from '@/lib/ledger37-ai-project-display';
import { buildOwnershipStockGroups, buildOwnershipUserGroups, type OwnershipEntry, type OwnershipScope, type OwnershipTotals } from '@/lib/ledger37-ai-ownership-display';
import type { AiProjectCalculationMode } from '@/lib/ledger37-ai-project-grouping';
import { ownershipBarMaximum, ownershipBarPercent } from '@/lib/ledger37-ai-ownership-bars';

const EMPTY_RATES: AiProjectCnyRates = {};
const GRID = 'grid grid-cols-[1.25fr_.85fr_1.1fr] items-center gap-1';
const STOCK_GRID = 'grid grid-cols-[1fr_.85fr_1.15fr_.65fr] items-center gap-1';
const SUMMARY = 'cursor-pointer list-none [&::-webkit-details-marker]:hidden';
function StockName({ row }: { row: Ledger37AiProjectStatsRow }) {
  const market = aiProjectMarketLabel(row);
  return <div className="min-w-0"><div className="flex min-w-0 items-center gap-1 text-[11px] font-medium text-[#48413C]"><span className="min-w-0 truncate" title={row.stockName ?? aiProjectStockTitle(row)}>{aiProjectStockTitle(row)}</span>{market && <span className="shrink-0 rounded border border-[#E6E0D8] bg-[#F3F0EB] px-0.5 text-[8px] font-normal leading-3 text-[#968573]">{market}</span>}</div><div className="mt-0.5 truncate text-[9px] text-[#A2968B]">{row.displaySymbol}{row.status === 'pending' ? ' · 待核验' : ''}</div></div>;
}
function QuantityCell({ entry }: { entry: Pick<OwnershipEntry, 'quantity' | 'row'> }) {
  return <div data-ownership-quantity data-quantity-exact={entry.quantity ?? undefined} className="min-w-0 text-right"><div className="break-all font-mono text-[10px] text-[#62584F]">{aiProjectPreciseText(entry.quantity)}</div><div className="text-[9px] text-[#A2968B]">{entry.quantity === null ? '待核验' : entry.row.quantityUnit ?? '单位待核验'}</div></div>;
}
function HoldingAmountCell({ entry }: { entry: Pick<OwnershipEntry, 'amountCny'> }) {
  return <div data-ownership-amount data-amount-exact={entry.amountCny ?? undefined} className="min-w-0 text-right"><div className="break-all font-mono text-[10px] text-[#62584F]">{aiProjectMoneyText(entry.amountCny)}</div><div className="text-[9px] text-[#A2968B]">{entry.amountCny === null ? '待核验' : '元'}</div></div>;
}
function CnyCell({ value, maximum, row, fxIsFetching, showBar = true }: { value: string | null; maximum: string | null; row: Ledger37AiProjectOwnershipRow; fxIsFetching: boolean; showBar?: boolean }) {
  const percent = aiProjectValueBarPercent(value, maximum);
  return <div data-ownership-cny data-cny-exact={value ?? undefined} className="min-w-0 text-right"><div className="break-all font-mono text-[11px] font-medium text-[#48413C]">{aiProjectMoneyText(value)}</div><div className="text-[9px] text-[#A2968B]">{value !== null ? '元' : row.status === 'pending' ? '待核验' : fxIsFetching ? '换算中 / 待核验' : '数据或汇率待核验'}</div>{showBar && percent !== null && <div data-ownership-value-bar role="meter" aria-label="个人初始金额比较条" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} title="本子列表最大初始金额为满格" className="pointer-events-none relative mt-1 h-1 w-full overflow-hidden rounded-full bg-[#EEE8E1]"><div className="absolute inset-y-0 right-0 rounded-full bg-[#B49A80]" style={{ width: `${percent}%` }} /></div>}</div>;
}
function PersonalBars({ entry, amountMaximum, pnlMaximum, scope, pnlOnly = false, initialMaximum = null }: { entry: OwnershipEntry; amountMaximum: string | null; pnlMaximum: string | null; scope: OwnershipScope; pnlOnly?: boolean; initialMaximum?: string | null }) {
  const initialPercent = ownershipBarPercent(entry.initialValueCny, initialMaximum);
  const amountPercent = ownershipBarPercent(entry.amountCny, amountMaximum);
  const pnlPercent = ownershipBarPercent(entry.pnlCny, pnlMaximum);
  const absolutePnl = entry.pnlCny?.replace(/^[+-]/, '') ?? null;
  const zero = absolutePnl !== null && /^0+(?:\.0+)?$/.test(absolutePnl);
  const negative = !zero && entry.pnlCny?.startsWith('-');
  const sign = entry.pnlCny === null ? 'unknown' : zero ? 'zero' : negative ? 'loss' : 'profit';
  const fill = sign === 'profit' ? '#B45E4F' : sign === 'loss' ? '#718F7D' : '#A2968B';
  const roundedText = aiProjectMoneyText(absolutePnl);
  const pnlText = entry.pnlCny === null ? '待核验' : `${roundedText === '0.00' ? '' : negative ? '-' : '+'}${roundedText} 元`;
  return <div data-ownership-personal-bars data-ownership-bar-maximum={pnlOnly ? initialMaximum ?? undefined : undefined} className={`${pnlOnly ? 'col-span-4' : 'col-span-3'} mt-1 space-y-1.5`}>
    {pnlOnly && <div className="grid grid-cols-[3rem_1fr_6rem] items-center gap-2 text-[9px]"><span className="whitespace-nowrap text-[#A2968B]">初始金额</span><div data-ownership-value-bar data-cny-exact={entry.initialValueCny ?? undefined} role={initialPercent === null ? undefined : 'meter'} aria-label="个人初始金额比较条" aria-valuemin={initialPercent === null ? undefined : 0} aria-valuemax={initialPercent === null ? undefined : 100} aria-valuenow={initialPercent ?? undefined} title="本票金额与盈亏共用人民币刻度" className="pointer-events-none relative h-1 overflow-hidden rounded-full bg-[#EEE8E1]">{initialPercent !== null && <div className="absolute inset-y-0 left-0 rounded-full bg-[#B49A80]" style={{ width: `${initialPercent}%` }} />}</div><span data-ownership-initial-bar-value className="break-all text-right font-mono text-[#85766B]">{entry.initialValueCny === null ? '待核验' : `${aiProjectMoneyText(entry.initialValueCny)} 元`}</span></div>}
    {!pnlOnly && <div className="grid grid-cols-[3rem_1fr_6rem] items-center gap-2 text-[9px]"><span className="whitespace-nowrap text-[#A2968B]">{scope === 'active' ? '持有金额' : '已结束金额'}</span><div data-ownership-amount-bar data-amount-exact={entry.amountCny ?? undefined} role={amountPercent === null ? undefined : 'meter'} aria-label={scope === 'active' ? '持有金额比较条' : '已结束金额比较条'} aria-valuemin={amountPercent === null ? undefined : 0} aria-valuemax={amountPercent === null ? undefined : 100} aria-valuenow={amountPercent ?? undefined} className="pointer-events-none relative h-1 overflow-hidden rounded-full bg-[#EEE8E1]">{amountPercent !== null && <div className="absolute inset-y-0 left-0 rounded-full bg-[#B49A80]" style={{ width: `${amountPercent}%` }} />}</div><span className="break-all text-right font-mono text-[#85766B]">{entry.amountCny === null ? '待核验' : `${aiProjectMoneyText(entry.amountCny)} 元`}</span></div>}
    <div className="grid grid-cols-[3rem_1fr_6rem] items-center gap-2 text-[9px]"><span className="whitespace-nowrap text-[#A2968B]">{pnlOnly ? scope === 'active' ? '用户浮盈' : '用户收益' : scope === 'active' ? '浮动盈亏' : '已实现收益'}</span><div data-ownership-pnl-bar data-pnl-exact={entry.pnlCny ?? undefined} data-pnl-sign={sign} role={pnlPercent === null ? undefined : 'meter'} aria-label={scope === 'active' ? '个人浮动盈亏比较条' : '个人已实现收益比较条'} aria-valuemin={pnlPercent === null ? undefined : 0} aria-valuemax={pnlPercent === null ? undefined : 100} aria-valuenow={pnlPercent ?? undefined} className="pointer-events-none relative h-1 overflow-hidden rounded-full bg-[#EEE8E1]">{pnlPercent !== null && <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pnlPercent}%`, backgroundColor: fill }} />}</div><span data-ownership-pnl data-pnl-exact={entry.pnlCny ?? undefined} className="break-all text-right font-mono" style={{ color: roundedText === '0.00' || entry.pnlCny === null ? '#85766B' : fill }}>{pnlText}</span></div>
  </div>;
}
function StockBars({ amountCny, pnlCny, amountMaximum, pnlMaximum, scope }: { amountCny: string | null; pnlCny: string | null; amountMaximum: string | null; pnlMaximum: string | null; scope: OwnershipScope }) {
  const amountPercent = ownershipBarPercent(amountCny, amountMaximum);
  const pnlPercent = ownershipBarPercent(pnlCny, pnlMaximum);
  const absolutePnl = pnlCny?.replace(/^[+-]/, '') ?? null;
  const zero = absolutePnl !== null && /^0+(?:\.0+)?$/.test(absolutePnl);
  const negative = !zero && pnlCny?.startsWith('-');
  const sign = pnlCny === null ? 'unknown' : zero ? 'zero' : negative ? 'loss' : 'profit';
  const fill = sign === 'profit' ? '#B45E4F' : sign === 'loss' ? '#718F7D' : '#A2968B';
  const rounded = aiProjectMoneyText(absolutePnl);
  return <div data-ownership-stock-bars className="mt-1 space-y-1.5">
    <div className="grid grid-cols-[3rem_1fr_6rem] items-center gap-2 text-[9px]"><span className="whitespace-nowrap text-[#A2968B]">{scope === 'active' ? '股票金额' : '已结束额'}</span><div data-ownership-stock-amount-bar data-amount-exact={amountCny ?? undefined} role={amountPercent === null ? undefined : 'meter'} aria-label="股票人民币总金额比较条" aria-valuemin={amountPercent === null ? undefined : 0} aria-valuemax={amountPercent === null ? undefined : 100} aria-valuenow={amountPercent ?? undefined} className="pointer-events-none relative h-1 overflow-hidden rounded-full bg-[#EEE8E1]">{amountPercent !== null && <div className="absolute inset-y-0 left-0 rounded-full bg-[#B49A80]" style={{ width: `${amountPercent}%` }} />}</div><span data-ownership-stock-amount data-amount-exact={amountCny ?? undefined} className="break-all text-right font-mono text-[#85766B]">{amountCny === null ? '待核验' : `${aiProjectMoneyText(amountCny)} 元`}</span></div>
    <div className="grid grid-cols-[3rem_1fr_6rem] items-center gap-2 text-[9px]"><span className="whitespace-nowrap text-[#A2968B]">股票盈亏</span><div data-ownership-stock-pnl-bar data-pnl-exact={pnlCny ?? undefined} data-pnl-sign={sign} role={pnlPercent === null ? undefined : 'meter'} aria-label="股票本身盈亏比较条" aria-valuemin={pnlPercent === null ? undefined : 0} aria-valuemax={pnlPercent === null ? undefined : 100} aria-valuenow={pnlPercent ?? undefined} className="pointer-events-none relative h-1 overflow-hidden rounded-full bg-[#EEE8E1]">{pnlPercent !== null && <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pnlPercent}%`, backgroundColor: fill }} />}</div><span data-ownership-stock-pnl data-pnl-exact={pnlCny ?? undefined} className="break-all text-right font-mono" style={{ color: rounded === '0.00' || pnlCny === null ? '#85766B' : fill }}>{pnlCny === null ? '待核验' : `${rounded === '0.00' ? '' : negative ? '-' : '+'}${rounded} 元`}</span></div>
  </div>;
}
function Totals({ totals, title, fxIsFetching }: { totals: OwnershipTotals; title: string; fxIsFetching: boolean }) {
  return <div data-ownership-totals className="border-t border-[#E8E4DF] bg-[#F9F7F4] px-2.5 py-2"><div className="flex items-center justify-between gap-2 text-[10px]"><span className="text-[#9A8777]">{title} · {totals.complete ? '合计' : '已核验小计'}</span><span data-ownership-total-cny data-cny-exact={totals.total ?? undefined} className="break-all text-right font-mono font-medium text-[#62584F]">{aiProjectMoneyText(totals.total ?? totals.knownSubtotal)} 元</span></div>{totals.pendingCount > 0 && <p className="pt-1 text-[9px] leading-4 text-[#9B7661]">{totals.pendingCount} 笔数据或汇率{fxIsFetching ? '读取中 / 待核验' : '待核验'}，未计入小计。</p>}</div>;
}
function BatchEvidence({ entry, rates }: { entry: OwnershipEntry; rates: AiProjectCnyRates }) {
  return <div className="border-t border-[#EFEAE4] bg-[#F8F6F3] px-2.5 py-2 text-[10px] leading-5 text-[#85766B]">
    {entry.rows.map(row => <div key={row.participationId} data-ownership-batch={row.participationId} className="border-t border-[#E7E1D9] py-1.5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-center justify-between gap-x-2 font-medium text-[#6F6053]"><span>No.{row.lotId} · 个人参与 No.{row.participationId}</span><span>{row.status === 'pending' ? '待核验' : row.status === 'active' ? '进行中' : '已结束'}</span></div>
      <p className="break-words">{row.projectName} · {row.symbol}</p>
      <div className="grid grid-cols-2 gap-x-2"><span>参与日期 {row.startDate ?? row.openedDate ?? '未记录'}</span><span className="text-right">批次日期 {row.lotOpenedDate ?? '未记录'}</span><span>登记分配 {aiProjectPreciseText(row.initialQuantity)} {row.quantityUnit ?? ''}</span><span className="text-right">剩余 {aiProjectPreciseText(row.remainingQuantity)} {row.quantityUnit ?? ''}</span><span>参与价 {aiProjectPreciseText(row.buyPrice)} {aiProjectCurrencyText(row.currency)}</span><span className="text-right">个人初始 {aiProjectMoneyText(aiProjectInitialValueCny(row, rates))} 元</span></div>
      {row.status === 'closed' && <p>已结束数量 {aiProjectPreciseText(row.closedQuantity)}{row.closedQuantity === null ? '（列表采用原始分配证据）' : ` ${row.quantityUnit ?? ''}`} · 结束日期 {row.closedDate ?? '未记录'}</p>}
      {row.pauseDate && <p>暂停日期 {row.pauseDate}</p>}
      <p>原批次数量 {aiProjectPreciseText(row.lotInitialQuantity)} {row.quantityUnit ?? ''}（仅作证据，不作为个人数量）</p>
      {row.currency !== 'CNY' && <p>原币个人初始金额 {aiProjectPreciseText(row.initialMarketValue)} {aiProjectCurrencyText(row.currency)}</p>}
      {row.note && <p className="break-words">备注：{row.note}</p>}{row.notice && <p className="break-words text-[#9B7661]">{row.notice}</p>}
    </div>)}
  </div>;
}
export default function Ledger37AiOwnership({ data, isPending, errorMessage, onRetry, rates = EMPTY_RATES, fxIsFetching = false, dimension }: {
  data?: Ledger37AiProjectOwnershipResult;
  isPending: boolean;
  errorMessage?: string;
  onRetry: () => void;
  rates?: AiProjectCnyRates;
  fxIsFetching?: boolean;
  dimension: 'users' | 'stocks';
}) {
  const [scope, setScope] = useState<OwnershipScope>('active');
  const [mode, setMode] = useState<AiProjectCalculationMode>('merged');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [tableSorts, setTableSorts] = useState<Record<string, R1TableSort>>({});
  const sortTable = (key: string, field: string) => setTableSorts(previous => ({ ...previous, [key]: nextR1TableSort(previous[key], field, field === 'name') }));
  const users = useMemo(() => buildOwnershipUserGroups(data, rates, scope, mode), [data, rates, scope, mode]);
  const stocks = useMemo(() => buildOwnershipStockGroups(data, rates, scope), [data, rates, scope]);
  const stockAmountMaximum = ownershipBarMaximum(stocks.map(stock => stock.amountCny));
  const stockPnlMaximum = ownershipBarMaximum(stocks.map(stock => stock.pnlCny));
  const setOpen = (key: string, open: boolean) => setExpanded(previous => previous[key] === open ? previous : { ...previous, [key]: open });
  const pendingCount = (data?.rows ?? []).filter(row => row.status === 'pending').length;
  const statusRows = dimension === 'stocks' && data?.stockRows !== undefined ? data.stockRows : data?.rows ?? [];
  const entryAttrs = (entry: OwnershipEntry) => ({ 'data-ownership-entry': entry.key, 'data-user-id': entry.userId, 'data-symbol': entry.symbol, 'data-participation-ids': entry.rows.map(row => row.participationId).join(',') });
  return <section data-testid="ai-project-ownership" data-ownership-dimension={dimension} data-ownership-scope={scope} className="mx-3">
    <div role="tablist" aria-label="R1个人持仓状态" className="mb-2 flex rounded-lg border border-[#E5E0D9] bg-[#EBE7E2] p-1">{([['active', '进行中'], ['closed', '已结束']] as const).map(([key, title]) => <button key={key} type="button" role="tab" aria-selected={scope === key} onClick={() => setScope(key)} className={`flex-1 rounded-md py-2 text-xs ${scope === key ? 'bg-white font-semibold text-[#A74D40] shadow-sm' : 'text-[#93857B]'}`}>{title}（{statusRows.filter(row => row.status === key).length} 笔）</button>)}</div>
    {dimension === 'users' && <div role="tablist" aria-label="个人持仓计算方式" className="mb-2 flex w-fit rounded-md border border-[#E5E0D9] bg-[#F3F0EB] p-0.5">{([['merged', '合并计算'], ['split', '分开计算']] as const).map(([key, title]) => <button key={key} type="button" role="tab" aria-selected={mode === key} onClick={() => setMode(key)} className={`rounded px-3 py-1.5 text-[10px] ${mode === key ? 'bg-white font-medium text-[#A74D40] shadow-sm' : 'text-[#93857B]'}`}>{title}</button>)}</div>}
    {pendingCount > 0 && <p className="mb-2 text-[10px] leading-4 text-[#9B7661]">另有 {pendingCount} 笔个人参与状态待核验，保留逐笔证据，不推定为零或已结束。</p>}
    <div className="overflow-hidden rounded-lg border border-[#E5E0D9] bg-white">
      {errorMessage ? <div className="px-4 py-8 text-center text-xs text-gray-500"><p>{errorMessage}</p><button type="button" onClick={onRetry} className="mt-3 text-[#A74D40]">重新读取</button></div> : isPending ? <div className="py-10 text-center text-xs text-gray-400">正在读取真实个人分配…</div> : dimension === 'users' ? <>
        {users.length === 0 && <p className="py-8 text-center text-xs text-gray-400">暂无成员</p>}
        {users.map(user => {
          const key = `user:${user.member.userId}`;
          const maximum = aiProjectValueBarMax(user.entries.map(entry => entry.initialValueCny));
          const amountMaximum = ownershipBarMaximum(user.entries.map(entry => entry.amountCny));
          const pnlMaximum = ownershipBarMaximum(user.entries.map(entry => entry.pnlCny));
          const entries = sortR1TableRows(user.entries, tableSorts[key], (entry, field) => field === 'name' ? aiProjectStockTitle(entry.row) : field === 'quantity' ? entry.amountCny : entry.initialValueCny, ['name']);
          return <details key={key} data-ownership-user-id={user.member.userId} open={expanded[key] ?? false} onToggle={event => setOpen(key, event.currentTarget.open)} className="border-b border-[#F0EDE9] last:border-b-0">
            <summary className={`${SUMMARY} flex items-center justify-between gap-2 px-2.5 py-3`}><div className="flex min-w-0 items-center gap-2"><UserAvatar username={user.member.username} nickname={user.member.displayName} avatar={user.member.avatar} size="sm" className="shrink-0 rounded-full" style={{ width: 28, height: 28, backgroundColor: '#B49A80' }} /><div className="min-w-0"><div className="truncate text-xs font-medium text-[#48413C]">{user.member.displayName || user.member.username || `用户 No.${user.member.userId}`}</div><div className="text-[9px] text-[#A2968B]">{user.member.historical ? '历史已退出成员 · ' : ''}{user.entries.length} 项 · {scope === 'active' ? '进行中' : '已结束'}</div></div></div><ChevronDown size={13} className="shrink-0 text-[#A2968B]" /></summary>
            <div className={`${GRID} border-y border-[#E8E4DF] bg-[#F9F7F4] px-2.5 py-2 text-[9px] text-[#9A8777]`}><Ledger37R1SortHeader field="name" sort={tableSorts[key]} onSort={field => sortTable(key, field)}>股票 / 批次</Ledger37R1SortHeader><Ledger37R1SortHeader field="quantity" sort={tableSorts[key]} onSort={field => sortTable(key, field)} className="text-right">{scope === 'active' ? '当前持有金额' : '已结束金额'}</Ledger37R1SortHeader><Ledger37R1SortHeader field="value" sort={tableSorts[key]} onSort={field => sortTable(key, field)} className="text-right">个人初始金额（元）</Ledger37R1SortHeader></div>
            {user.entries.length === 0 && <p className="py-5 text-center text-[10px] text-gray-400">暂无{scope === 'active' ? '进行中' : '已结束'}个人参与</p>}
            {entries.map(entry => <details key={entry.key} {...entryAttrs(entry)} className="border-b border-[#F0EDE9]"><summary className={`${SUMMARY} ${GRID} px-2.5 py-2`}><div className="min-w-0"><StockName row={entry.row} /><div className="flex items-center gap-1 text-[9px] text-[#A2968B]"><span>{entry.rows.length > 1 ? `${entry.rows.length} 笔个人参与` : `No.${entry.row.lotId}`}</span><ChevronDown size={9} /></div></div><HoldingAmountCell entry={entry} /><CnyCell value={entry.initialValueCny} maximum={maximum} row={entry.row} fxIsFetching={fxIsFetching} showBar={false} /><PersonalBars entry={entry} amountMaximum={amountMaximum} pnlMaximum={pnlMaximum} scope={scope} /></summary><BatchEvidence entry={entry} rates={rates} /></details>)}
            <Totals totals={user.totals} title="个人初始金额" fxIsFetching={fxIsFetching} />
            {user.entries.length > 0 && <p className="bg-[#F9F7F4] px-2.5 pb-2 text-[9px] leading-4 text-[#A2968B]">金额条以本用户当前列表最大人民币金额为满格；盈亏条以本列表最大绝对盈亏为满格。{scope === 'active' ? '持有金额按当前价折算；盈亏仅为当前个人持仓浮盈，不含已卖出部分。' : '已结束金额及收益按原卖出锁定汇率折算。'}</p>}
          </details>;
        })}
      </> : <>
        {stocks.length === 0 && <p className="py-8 text-center text-xs text-gray-400">暂无{scope === 'active' ? '进行中' : '已结束'}个人持仓</p>}
        {stocks.map(stock => {
          const key = `stock:${stock.key}`;
          const maximum = ownershipBarMaximum(stock.entries.flatMap(entry => [entry.initialValueCny, entry.pnlCny]));
          const pnlMaximum = maximum;
          const fullStock = stock.stockRows.length > 0;
          const shareFor = (entry: OwnershipEntry) => fullStock ? entry.amountSharePercent : entry.quantitySharePercent;
          const entries = sortR1TableRows(stock.entries, tableSorts[key], (entry, field) => field === 'name' ? entry.member.displayName || entry.member.username : field === 'quantity' ? entry.quantity : field === 'share' ? shareFor(entry) === null ? null : String(shareFor(entry)) : entry.initialValueCny, ['name']);
          return <details key={key} data-ownership-symbol={stock.symbol} data-ownership-stock-key={stock.key} data-stock-lot-ids={stock.stockRows.map(row => row.lotId).join(',')} open={expanded[key] ?? false} onToggle={event => setOpen(key, event.currentTarget.open)} className="border-b border-[#F0EDE9] last:border-b-0">
            <summary className={`${SUMMARY} px-2.5 py-2.5`}><div className="flex items-center justify-between gap-2"><StockName row={stock.row} /><ChevronDown size={13} className="shrink-0 text-[#A2968B]" /></div><div className="mt-1 flex flex-wrap justify-between gap-x-2 gap-y-1 text-[9px] text-[#93857B]"><span>{stock.holderCount} 位{scope === 'active' ? '持有人' : '已结束参与人'} · {aiProjectPreciseText(fullStock ? stock.stockQuantity : stock.quantity)} {stock.row.quantityUnit ?? '单位待核验'}</span><span>{fullStock ? '股票初始' : stock.totals.complete ? '个人初始合计' : '已核验小计'} {aiProjectMoneyText(fullStock ? stock.stockInitialValueCny : stock.totals.total ?? stock.totals.knownSubtotal)} 元</span></div><StockBars amountCny={stock.amountCny} pnlCny={stock.pnlCny} amountMaximum={stockAmountMaximum} pnlMaximum={stockPnlMaximum} scope={scope} /></summary>
            <div className={`${STOCK_GRID} border-y border-[#E8E4DF] bg-[#F9F7F4] px-2.5 py-2 text-[9px] text-[#9A8777]`}><Ledger37R1SortHeader field="name" sort={tableSorts[key]} onSort={field => sortTable(key, field)}>用户</Ledger37R1SortHeader><Ledger37R1SortHeader field="quantity" sort={tableSorts[key]} onSort={field => sortTable(key, field)} className="text-right">对应数量</Ledger37R1SortHeader><Ledger37R1SortHeader field="value" sort={tableSorts[key]} onSort={field => sortTable(key, field)} className="text-right">初始金额（元）</Ledger37R1SortHeader><Ledger37R1SortHeader field="share" sort={tableSorts[key]} onSort={field => sortTable(key, field)} className="text-right leading-3">{fullStock ? <>占本票<br />金额比例</> : <>本列表<br />股数占比</>}</Ledger37R1SortHeader></div>
            {entries.map(entry => <details key={entry.key} {...entryAttrs(entry)} className="border-b border-[#F0EDE9]"><summary className={`${SUMMARY} ${STOCK_GRID} px-2.5 py-2`}><div className="min-w-0"><div className="truncate text-[11px] font-medium text-[#48413C]">{entry.member.displayName || entry.member.username || `用户 No.${entry.userId}`}</div><div className="mt-0.5 flex items-center gap-0.5 text-[9px] text-[#A2968B]"><span className="truncate">{entry.member.historical ? '历史成员 · ' : ''}{entry.rows.length} 笔</span><ChevronDown size={9} /></div></div><QuantityCell entry={entry} /><CnyCell value={entry.initialValueCny} maximum={maximum} row={entry.row} fxIsFetching={fxIsFetching} showBar={false} /><span data-ownership-share className="text-right font-mono text-[10px] text-[#85766B]">{shareFor(entry) === null ? '—' : `${shareFor(entry)}%`}</span><PersonalBars entry={entry} amountMaximum={null} pnlMaximum={pnlMaximum} scope={scope} initialMaximum={maximum} pnlOnly /></summary><BatchEvidence entry={entry} rates={rates} /></details>)}
            <Totals totals={stock.totals} title="本票真实个人初始金额" fxIsFetching={fxIsFetching} />
            <p className="bg-[#F9F7F4] px-2.5 pb-2 text-[9px] leading-4 text-[#A2968B]">{fullStock ? '占本票金额比例＝个人金额÷股票完整金额；未分配部分不算作用户持有。股票盈亏按股票本身涨跌计算，用户盈亏按个人实际持仓反向计算，不代表总盘比例。' : `本列表股数占比仅为本状态本票实际个人数量占比，不代表总盘比例${stock.row.quantityUnit === '币' ? '；数字币按币数计算' : ''}。`}{stock.quantity === null ? '数量证据不完整，占比待核验。' : ''}</p>
          </details>;
        })}
      </>}
    </div>
    <p className="px-1 pt-3 text-[10px] leading-5 text-gray-400">按真实个人分配统计，不含观察账户；初始金额＝个人参与价×登记分配数量，不代表现金入金；外币使用当前参考汇率，不改历史结算。USD 与 USDT 分别使用各自汇率，缺漏仅显示已核验小计。</p>
  </section>;
}
