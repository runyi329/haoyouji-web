import { useEffect, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { beijingTradeInputTime, parseTradeInputTime } from "@/components/StockTagTradeDialog";
import { isValidCryptoPortfolioQuantity, portfolioMarket, portfolioQuantityUnit, portfolioQuotePrefix, portfolioCurrency, portfolioDisplaySymbol } from "@shared/portfolio-instruments";
import type { StockLotDownsideRuleSaveDraft, StockLotDownsideRuleView } from "@/components/StockTagDownsideRulePanel";
import { StockLotRiskSettingsPanel } from "@/components/StockLotRiskSettingsPanel";

export type EditableStockBuyOrder = {
  lotId: number;
  eventId: number;
  stockName: string;
  symbol: string;
  quantity: number;
  executionPrice: number;
  actualTradedAt: string;
  note: string;
  minimumQuantity?: number;
  hasSales?: boolean;
  marketPrice?: number | null;
  currentCountedPrice?: number | null;
  countedMarketValue?: number | null;
  countedFloatingPnl?: number | null;
  currentDownsideRule?: StockLotDownsideRuleView | null;
};

type Props = {
  categoryId: number;
  order: EditableStockBuyOrder | null;
  canEdit: boolean;
  readOnlyPreview?: boolean;
  onClose: () => void;
  onRequestCancel?: (order: EditableStockBuyOrder) => void;
  onRequestParticipationEdit?: (order: EditableStockBuyOrder) => void;
  isViewingAs?: boolean;
  allowDownside?: boolean;
  currentMarketPrice?: number | null;
  currentCountedPrice?: number | null;
  onPreviewDownsideChange?: (lotId: number, rule: StockLotDownsideRuleSaveDraft) => Promise<void> | void;
  previewDownsideRule?: StockLotDownsideRuleView | null;
};

/** Modify the original opening order without voiding/reopening a numbered lot. */
export function StockTagBuyEditDialog({ categoryId, order, canEdit, readOnlyPreview = false, onClose, onRequestCancel, onRequestParticipationEdit, isViewingAs = false, allowDownside = true, onPreviewDownsideChange, previewDownsideRule, currentMarketPrice, currentCountedPrice }: Props) {
  const utils = trpc.useUtils();
  const [quantity, setQuantity] = useState("");
  const [price, setPrice] = useState("");
  const [tradedAt, setTradedAt] = useState("");
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");
  const [activeTab, setActiveTab] = useState<"edit" | "downside">("edit");
  const [downsidePending, setDownsidePending] = useState(false);
  const [selectedParticipationIds, setSelectedParticipationIds] = useState<number[]>([]);
  const [confirmationKey, setConfirmationKey] = useState<string | null>(null);
  const matrixQuery = trpc.ledger.getStockLotParticipationMatrix.useQuery(
    { ledgerId: 37, categoryId },
    { enabled: !!order && canEdit && !isViewingAs && Number.isInteger(categoryId) && categoryId > 0, staleTime: 0 },
  );
  const matrix = matrixQuery.data;
  const matrixReady = !!order && canEdit && !isViewingAs && matrix?.canEdit === true && !matrixQuery.isFetching && !matrixQuery.error;
  const matrixLot = matrixReady ? matrix.lots.find(lot => Number(lot.id) === order.lotId) : undefined;
  // Group prices/quantities are presentation only. Compare the unchanged single stored segment.
  const members = (matrixLot?.participations || []).map((group: any) => {
    const row = group.segments?.[0] ?? group;
    const member = matrix?.members.find(member => Number(member.userId) === Number(row.userId));
    const locked = order?.hasSales || matrixLot?.status === "closed" || Number(matrixLot?.globallySoldQuantity || 0) > 0
      || Number(group.closedQuantity || 0) > 0 || Number(row.closedQuantity || 0) > 0
      || group.hasTransferHistory || group.hasMultipleSegments || (group.segments?.length || 0) > 1
      || row.hasTransferHistory || row.hasMultipleSegments || row.transferEntryAt || Number(row.transferOutQuantity || 0) > 0
      || group.pauseDate || row.pauseDate || order?.currentDownsideRule || matrixLot?.downsideRule
      || group.downsideRule || row.downsideRule || Number(matrixLot?.downsideRuleVersion || 0) > 0
      || Number(group.downsideRuleVersion || 0) > 0 || Number(row.downsideRuleVersion || 0) > 0;
    const valid = Number.isInteger(row.id) && row.id > 0 && Number.isInteger(row.userId) && row.userId > 0
      && Number.isFinite(row.entryPrice) && row.entryPrice > 0 && Number.isFinite(row.allocatedQuantity) && row.allocatedQuantity > 0
      && Number.isFinite(row.remainingQuantity) && row.remainingQuantity > 0 && !!member;
    return {
      name: String(member?.name || `用户#${row.userId}`), locked: !!locked || !valid,
      snapshot: {
        participationId: Number(row.id), userId: Number(row.userId), expectedEntryPrice: row.entryPrice as number,
        expectedAllocatedQuantity: row.allocatedQuantity as number, expectedRemainingQuantity: row.remainingQuantity as number,
        expectedStartDate: String(row.storedStartDate ?? row.startDate ?? ""), expectedPauseDate: String(row.pauseDate ?? ""),
      },
    };
  });
  const selectedMembers = members.filter(member => selectedParticipationIds.includes(member.snapshot.participationId));
  const draftKey = JSON.stringify({ categoryId, order, quantity, price, tradedAt, note, reason,
    selectedParticipationIds, selectedMembers, matrixReady, lotId: matrixLot?.id });
  const confirming = confirmationKey !== null && confirmationKey === draftKey;
  const nativeNumber = (value: number) => Number.isFinite(value) ? value.toLocaleString("zh-CN", { maximumFractionDigits: 8 }) : "—";
  const impact = (member: typeof members[number]) => (Number(price) - member.snapshot.expectedEntryPrice) * member.snapshot.expectedRemainingQuantity;
  const signedImpact = (member: typeof members[number]) => `${impact(member) >= 0 ? "+" : ""}${nativeNumber(impact(member))}`;
  useEffect(() => {
    setActiveTab("edit");
    setDownsidePending(false);
    setSelectedParticipationIds([]);
    setConfirmationKey(null);
    if (!order) return;
    setQuantity(String(order.quantity));
    setPrice(String(order.executionPrice));
    setTradedAt(beijingTradeInputTime(new Date(order.actualTradedAt)));
    setNote(order.note);
    setReason("");
  }, [order]);
  const mutation = trpc.ledger.updateStockTagBuy.useMutation({
    onSuccess: (_result, variables) => {
      const selectedCount = variables.syncParticipantEntries?.length || 0;
      const count = _result && 'syncedParticipantCount' in _result ? Number(_result.syncedParticipantCount) : selectedCount;
      toast.success(count > 0 ? `买入订单已保存，已同步${count}位成员的个人入场价；份额和日期保留`
        : selectedCount > 0 ? "已保存；所选成员的个人入场价已与账户价一致，无需改价" : "买入订单已修改，原编号及成员份额保留");
      setSelectedParticipationIds([]);
      setConfirmationKey(null);
      onClose();
      // Drop the old named matrix before reopening; invalidation also refreshes active observers.
      void utils.ledger.getStockLotParticipationMatrix.reset({ ledgerId: 37, categoryId });
      for (const name of ["getStockTagPortfolio", "getStockLotParticipationMatrix", "getMyStockTagParticipantPortfolio", "getStockTagPublicPortfolio", "getStockTagDailySnapshots"] as const) {
        void utils.ledger[name].invalidate({ ledgerId: 37, categoryId });
      }
      void utils.ledger.getMyLedger37AiStockPool.invalidate();
    },
    onError: error => { setConfirmationKey(null); toast.error(`修改失败：${error.message}`); },
  });
  const close = () => { if (!mutation.isPending && !downsidePending) onClose(); };
  const submit = () => {
    if (!canEdit || isViewingAs || !order || mutation.isPending || !Number.isInteger(categoryId) || categoryId <= 0
      || !Number.isInteger(order.lotId) || order.lotId <= 0 || !Number.isInteger(order.eventId) || order.eventId <= 0) return;
    if (readOnlyPreview || import.meta.env.DEV) return toast.info("热预览仅展示编辑，不会修改正式订单");
    const parsedQuantity = Number(quantity);
    const executionPrice = Number(price);
    const isCrypto = portfolioMarket(order.symbol) === "CRYPTO";
    if (!Number.isFinite(parsedQuantity) || parsedQuantity <= 0) return toast.error("请输入正确的买入数量");
    if (isCrypto && !isValidCryptoPortfolioQuantity(quantity)) return toast.error("币数量最小0.00000001，最多8位小数");
    if (!Number.isFinite(executionPrice) || executionPrice <= 0) return toast.error("请输入正确的买入价格");
    if (parsedQuantity < Number(order.minimumQuantity || 0)) return toast.error("买入数量不能小于已有成员份额，请先调整分配");
    if (!reason.trim()) return toast.error("请填写修改原因");
    const originalInputTime = beijingTradeInputTime(new Date(order.actualTradedAt));
    const actualDate = tradedAt === originalInputTime ? new Date(order.actualTradedAt) : parseTradeInputTime(tradedAt, "buy", true);
    if (!Number.isFinite(actualDate.getTime())) return toast.error("请选择有效的买入时间");
    if (actualDate.getTime() > Date.now()) return toast.error("买入时间不能晚于当前时间");
    if (order.hasSales && (parsedQuantity !== order.quantity || executionPrice !== order.executionPrice || actualDate.getTime() !== Date.parse(order.actualTradedAt))) {
      return toast.error("本批次已有卖出记录，只能修改备注，不能改动历史成交金额或日期");
    }
    if (selectedParticipationIds.length > 0) {
      if (executionPrice !== Number(executionPrice.toFixed(8))) return toast.error("同步个人入场价的价格最多8位小数");
      if (!matrixReady || !matrixLot || selectedMembers.length !== selectedParticipationIds.length || selectedMembers.some(member => member.locked)) {
        setConfirmationKey(null);
        return toast.error("成员份额已变化或暂不可同步，请刷新后重新选择");
      }
      if (!confirming) { setConfirmationKey(draftKey); return; }
    }
    mutation.mutate({
      ledgerId: 37, categoryId, lotId: order.lotId, eventId: order.eventId,
      quantity: parsedQuantity, executionPrice, actualTradedAt: actualDate.toISOString(), note, reason: reason.trim(),
      expected: { quantity: order.quantity, executionPrice: order.executionPrice, actualTradedAt: order.actualTradedAt, note: order.note },
      ...(selectedMembers.length > 0 ? { syncParticipantEntries: selectedMembers.map(member => member.snapshot) } : {}),
    });
  };
  const requestCancel = () => {
    if (!canEdit || isViewingAs || !order || order.hasSales || mutation.isPending || !onRequestCancel) return;
    if (readOnlyPreview || import.meta.env.DEV) return toast.info("热预览仅展示，不会撤销正式订单");
    onRequestCancel(order);
  };
  const requestParticipationEdit = () => {
    if (!canEdit || isViewingAs || !order || mutation.isPending || downsidePending || !onRequestParticipationEdit) return;
    onRequestParticipationEdit(order);
  };
  return <Dialog open={!!order && canEdit && !isViewingAs} onOpenChange={open => { if (!open) close(); }}>
    <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>修改买入订单</DialogTitle></DialogHeader>
      {canEdit && <div role="tablist" aria-label="股票修改设置" className="grid grid-cols-2 gap-1 rounded-lg bg-[#FAF3ED] p-1">
        <button id="stock-buy-edit-tab" type="button" role="tab" aria-selected={activeTab === "edit"} aria-controls="stock-buy-edit-panel" disabled={mutation.isPending || downsidePending} onClick={() => { if (!mutation.isPending && !downsidePending) setActiveTab("edit"); }} className={`rounded-md py-2 text-sm font-medium ${activeTab === "edit" ? "bg-[#C62828] text-white" : "text-gray-600"}`}>修改</button>
        {allowDownside && !isViewingAs && <button id="stock-buy-downside-tab" type="button" role="tab" aria-selected={activeTab === "downside"} aria-controls="stock-buy-downside-panel" disabled={mutation.isPending || downsidePending} onClick={() => { if (!mutation.isPending && !downsidePending && canEdit && !isViewingAs) setActiveTab("downside"); }} className={`rounded-md py-2 text-sm font-medium ${activeTab === "downside" ? "bg-[#C62828] text-white" : "text-gray-600"}`}>强平/止盈</button>}
      </div>}
      {order && <div className="space-y-4 pt-1">
        <div className="rounded-lg bg-[#FAF3ED] px-3 py-2">
          <div className="break-words text-sm font-semibold">{order.stockName} <span className="text-xs font-normal text-gray-500">{portfolioDisplaySymbol(order.symbol)}</span></div>
          <div className="mt-1 text-[11px] text-gray-500">保留原持仓编号及股票标的，不会重新开仓。</div>
        </div>
        {activeTab === "downside" && allowDownside && canEdit && !isViewingAs ? <StockLotRiskSettingsPanel key={order.lotId} categoryId={categoryId} order={order} canEdit={canEdit} isViewingAs={isViewingAs} readOnlyPreview={readOnlyPreview} onClose={onClose} onPendingChange={setDownsidePending} currentMarketPrice={currentMarketPrice} currentCountedPrice={currentCountedPrice} previewDownsideRule={previewDownsideRule} onPreviewDownsideChange={onPreviewDownsideChange} /> : <div role="tabpanel" id="stock-buy-edit-panel" aria-labelledby="stock-buy-edit-tab" className="space-y-4">
        {order.hasSales && <div role="status" className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">本批次已有卖出记录：成交信息已锁定，仍可修改开仓备注。</div>}
        <div className="grid grid-cols-2 gap-3">
          <div><Label htmlFor="buy-edit-price">账户买入价格（{portfolioQuotePrefix(portfolioCurrency(order.symbol))}）</Label><Input id="buy-edit-price" inputMode="decimal" value={price} onChange={event => { if (!mutation.isPending && !isViewingAs && !order.hasSales) { setPrice(event.target.value); setConfirmationKey(null); } }} disabled={mutation.isPending || isViewingAs || order.hasSales} className="mt-1" /></div>
          <div><Label htmlFor="buy-edit-quantity">原买入数量（{portfolioQuantityUnit(order.symbol)}）</Label><Input id="buy-edit-quantity" inputMode="decimal" value={quantity} onChange={event => { if (!mutation.isPending && !isViewingAs && !order.hasSales) { setQuantity(event.target.value); setConfirmationKey(null); } }} disabled={mutation.isPending || isViewingAs || order.hasSales} className="mt-1" /></div>
        </div>
        <div><Label htmlFor="buy-edit-time">实际买入时间（北京时间）</Label><Input id="buy-edit-time" type="datetime-local" value={tradedAt} onChange={event => { if (!mutation.isPending && !isViewingAs && !order.hasSales) { setTradedAt(event.target.value); setConfirmationKey(null); } }} disabled={mutation.isPending || isViewingAs || order.hasSales} className="mt-1" /></div>
        <div><Label htmlFor="buy-edit-note">开仓备注</Label><textarea id="buy-edit-note" rows={3} maxLength={3000} value={note} onChange={event => { if (!mutation.isPending && !isViewingAs) { setNote(event.target.value.slice(0, 3000)); setConfirmationKey(null); } }} disabled={mutation.isPending || isViewingAs} className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" /></div>
        <div><Label htmlFor="buy-edit-reason">修改原因</Label><Input id="buy-edit-reason" maxLength={300} value={reason} onChange={event => { if (!mutation.isPending && !isViewingAs) { setReason(event.target.value); setConfirmationKey(null); } }} disabled={mutation.isPending || isViewingAs} placeholder="例如：买入价格填错" className="mt-1" /></div>
        {!isViewingAs && <section aria-label="可选同步个人入场价" className="rounded-lg border border-gray-200 px-3 py-2 text-xs">
          <div className="font-semibold">同步个人入场价（可选）</div>
          <p className="mt-1 text-[11px] leading-5 text-gray-500">账户原买入价：{nativeNumber(order.executionPrice)} {portfolioCurrency(order.symbol)}。个人入场价独立保存；不默认选择任何人，未勾选者完全不变。也可不改账户价，只将勾选成员同步到当前填写的账户价。</p>
          {onRequestParticipationEdit && <button type="button" data-participation-edit-entry onClick={requestParticipationEdit} disabled={mutation.isPending || downsidePending || !canEdit || isViewingAs} className="mt-1 text-[#C62828] underline underline-offset-2 disabled:opacity-50">单独修改个人入场价 / 分配</button>}
          {matrixQuery.isFetching ? <p role="status" className="mt-2 text-gray-500">正在读取真实成员份额…</p> : !matrixReady || !matrixLot ? <p role="status" className="mt-2 text-amber-700">暂无法核验本订单成员份额，不能同步。<button type="button" disabled={mutation.isPending} onClick={() => { setConfirmationKey(null); void matrixQuery.refetch(); }} className="ml-1 underline">重新读取</button></p> : members.length === 0 ? <p className="mt-2 text-gray-500">该订单暂无已分配的真实成员份额。</p> : <div className="mt-2 space-y-2">
            {members.map(member => {
              const selected = selectedParticipationIds.includes(member.snapshot.participationId);
              return <div key={member.snapshot.participationId} className="rounded-md bg-[#FAF3ED] px-2 py-2">
                <label className="flex items-start gap-2"><input type="checkbox" aria-label={`同步${member.name}的个人入场价`} checked={selected} disabled={member.locked || mutation.isPending || !canEdit || isViewingAs || readOnlyPreview || import.meta.env.DEV} onChange={event => {
                  if (member.locked || mutation.isPending || !canEdit || isViewingAs || readOnlyPreview || import.meta.env.DEV || !matrixReady) return;
                  setSelectedParticipationIds(previous => event.target.checked ? [...previous.filter(id => id !== member.snapshot.participationId), member.snapshot.participationId] : previous.filter(id => id !== member.snapshot.participationId));
                  setConfirmationKey(null);
                }} className="mt-0.5" /><span className="min-w-0 break-words"><b>{member.name}</b><span className="block mt-0.5 text-[11px] text-gray-600">个人入场价 {nativeNumber(member.snapshot.expectedEntryPrice)} {portfolioCurrency(order.symbol)} · 分配 {nativeNumber(member.snapshot.expectedAllocatedQuantity)} / 剩余 {nativeNumber(member.snapshot.expectedRemainingQuantity)} {portfolioQuantityUnit(order.symbol)}</span></span></label>
                {member.locked ? <p className="mt-1 text-[11px] text-gray-500">历史或参与配置已锁定，不可选择同步。</p> : selected && Number.isFinite(Number(price)) && Number(price) > 0 && <p className="mt-1 text-[11px] leading-5 text-[#C62828]">{nativeNumber(member.snapshot.expectedEntryPrice)} → {nativeNumber(Number(price))} {portfolioCurrency(order.symbol)}；个人收益变动 {signedImpact(member)} {portfolioCurrency(order.symbol)}</p>}
              </div>;
            })}
          </div>}
          <p className="mt-2 text-[11px] leading-5 text-gray-500">个人收益变动 =（新入场价 − 旧入场价）× 剩余数量，按原币计算，不作汇率折算。仅同步所选入场价，不改变任何成员数量或参与日期；历史日结、卖出、结算、规则及转让保护仍由服务器校验。</p>
        </section>}
        <div className="rounded-lg bg-[#FAF3ED] px-3 py-2 text-[11px] leading-5 text-gray-600">修改不会自动改变成员份额、入场价和参与日期。只有上方明确勾选的个人入场价才与原订单一次原子保存。已计入历史日结或已有卖出、结算的买入记录不能直接改成交信息；修改前的信息会保留在操作日志。</div>
        {confirming && <section role="alert" aria-label="同步保存二次确认" className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-5">
          <div className="font-semibold">请再次确认同步影响</div>
          <p>账户买入价：{nativeNumber(order.executionPrice)} → {nativeNumber(Number(price))} {portfolioCurrency(order.symbol)}</p>
          <p>已选 {selectedMembers.length} 位：{selectedMembers.map(member => member.name).join("、")}；其他成员不变。</p>
          {selectedMembers.map(member => <p key={member.snapshot.participationId}>{member.name}：{nativeNumber(member.snapshot.expectedEntryPrice)} → {nativeNumber(Number(price))} {portfolioCurrency(order.symbol)}；剩余 {nativeNumber(member.snapshot.expectedRemainingQuantity)} {portfolioQuantityUnit(order.symbol)}；个人收益变动 {signedImpact(member)} {portfolioCurrency(order.symbol)}</p>)}
          <p>所选入场价与订单在同一请求中保存；数量、参与日期保留。不确认则不会写入。</p>
          <button type="button" disabled={mutation.isPending} onClick={() => setConfirmationKey(null)} className="mt-1 underline underline-offset-2">取消确认</button>
        </section>}
        {(readOnlyPreview || import.meta.env.DEV) && <div role="status" className="text-xs text-gray-500">此热链接只供预览，不会保存到正式账目。</div>}
        <div className="flex gap-2"><Button variant="outline" className="flex-1" onClick={close} disabled={mutation.isPending}>取消</Button><Button className="flex-1 bg-[#D32F2F] hover:bg-[#B71C1C]" onClick={submit} disabled={mutation.isPending || !canEdit || isViewingAs || readOnlyPreview || import.meta.env.DEV}>{mutation.isPending ? "保存中…" : confirming ? "确认同步并保存" : "保存修改"}</Button></div>
        {onRequestCancel && !order.hasSales && <button type="button" data-buy-cancel-entry onClick={requestCancel} disabled={mutation.isPending || !canEdit || isViewingAs || readOnlyPreview || import.meta.env.DEV} className="w-full py-1 text-xs text-gray-500 underline underline-offset-2 disabled:opacity-50">整笔录错？撤销录入</button>}
        </div>}
      </div>}
    </DialogContent>
  </Dialog>;
}
