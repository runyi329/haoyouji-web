import { useEffect, useState } from "react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { portfolioCurrency, portfolioQuotePrefix } from "@shared/portfolio-instruments";
import { stockLotUpsideThreshold, type StockLotUpsideRule } from "@shared/stock-lot-downside";
import type { EditableStockBuyOrder } from "./StockTagBuyEditDialog";
import { beijingStockTagDownsideDate, isValidStockTagDownsideStartDate } from "./StockTagDownsideRulePanel";

type Props = {
  categoryId: number;
  order: EditableStockBuyOrder;
  canEdit: boolean;
  readOnlyPreview?: boolean;
  isViewingAs?: boolean;
  onClose: () => void;
  onPendingChange?: (pending: boolean) => void;
  /** The central inline editor already renders the real scoped valuation above the form. */
  hideValuationSummary?: boolean;
  labelledBy?: string;
};

export function validateStockTagUpsideDraft(enabled: boolean, percent: string, startDate: string): {
  enabled: boolean; profitPercent: number; startDate: string;
} | string {
  const profitPercent = Number(percent);
  if (!percent.trim() || !Number.isFinite(profitPercent) || profitPercent <= 0 || profitPercent > 10_000) {
    return "盈利比例须大于0且不超过10000%";
  }
  if (Number(profitPercent.toFixed(8)) !== profitPercent) return "盈利比例最多支持8位小数";
  if (!isValidStockTagDownsideStartDate(startDate)) return "请选择有效的启用日期（YYYY-MM-DD）";
  return { enabled, profitPercent, startDate };
}

/** Independent take-profit editor; never creates or overwrites a downside rule. */
export function StockTagUpsideRulePanel({ categoryId, order, canEdit, readOnlyPreview = false, isViewingAs = false,
  onClose, onPendingChange, hideValuationSummary = false, labelledBy }: Props) {
  const utils = trpc.useUtils();
  const localPreview = readOnlyPreview || import.meta.env.DEV;
  const query = trpc.ledger.getStockLotUpsideRule.useQuery(
    { ledgerId: 37, categoryId, lotId: order.lotId },
    { enabled: canEdit && !isViewingAs && !localPreview && Number.isInteger(order.lotId) && order.lotId > 0,
      staleTime: 0, refetchOnWindowFocus: false, retry: false },
  );
  const savedRule: StockLotUpsideRule | null | undefined = query.data;
  const [enabled, setEnabled] = useState(false);
  const [profitPercent, setProfitPercent] = useState("10");
  const [startDate, setStartDate] = useState(() => beijingStockTagDownsideDate());
  const [appliedPrefillKey, setAppliedPrefillKey] = useState<string | null>(null);
  const mutation = trpc.ledger.setStockLotUpsideRule.useMutation({
    onSuccess: rule => {
      toast.success(rule.enabled
        ? "止盈规则已保存到正式账目；盈利超过门槛的部分不计入，门槛以内盈利仍全额计入，不会自动卖出。"
        : "止盈规则已保存到正式账目并关闭；当前盈利全部正常计入。");
      void utils.ledger.getStockLotUpsideRule.invalidate({ ledgerId: 37, categoryId, lotId: order.lotId });
      void utils.ledger.getForcedLiquidationSettings.invalidate({ ledgerId: 37 });
      void utils.ledger.getForcedLiquidationSettingDetail.invalidate({ ledgerId: 37, categoryId, lotId: order.lotId });
      for (const name of ["getStockTagPortfolio", "getStockLotParticipationMatrix", "getMyStockTagParticipantPortfolio",
        "getStockTagPublicPortfolio", "getStockTagDailySnapshots", "getStockTagCalendar"] as const) {
        void utils.ledger[name].invalidate({ ledgerId: 37, categoryId });
      }
      for (const name of ["getMyR1AiParticipationPortfolio", "getMyLedger37AiStockPool", "getMyLedger37AiWalletValue",
        "getMyLedger37HoldingSources", "getMyStockTagOverview", "getMyStockTagObservationOverview", "getCategories"] as const) {
        void utils.ledger[name].invalidate({ ledgerId: 37 });
      }
      onClose();
    },
    onError: error => {
      toast.error(`止盈规则保存失败：${error.message}`);
      void query.refetch();
    },
  });
  const pending = mutation.isPending;
  useEffect(() => { onPendingChange?.(pending); }, [pending, onPendingChange]);
  const loading = !localPreview && (query.isPending || query.isFetching);
  const ruleReadError = !localPreview && !!query.error;
  const prefillKey = JSON.stringify([order.lotId, savedRule?.version, savedRule?.enabled, savedRule?.profitPercent,
    savedRule?.thresholdPrice, savedRule?.startDate, savedRule?.effectiveAt]);
  useEffect(() => {
    if (pending || loading || ruleReadError || appliedPrefillKey === prefillKey) return;
    setEnabled(savedRule?.enabled ?? false);
    const derived = savedRule && Number.isFinite(savedRule.thresholdPrice) && savedRule.thresholdPrice > 0
      && Number.isFinite(order.executionPrice) && order.executionPrice > 0
      ? Number((((savedRule.thresholdPrice / order.executionPrice) - 1) * 100).toFixed(8))
      : 10;
    setProfitPercent(String(savedRule?.profitPercent ?? (Number.isFinite(derived) && derived > 0 ? derived : 10)));
    setStartDate(savedRule?.startDate && isValidStockTagDownsideStartDate(savedRule.startDate)
      ? savedRule.startDate : beijingStockTagDownsideDate());
    setAppliedPrefillKey(prefillKey);
  }, [prefillKey, appliedPrefillKey, pending, loading, ruleReadError, savedRule, order.executionPrice]);
  const blocked = pending || !canEdit || isViewingAs || loading || !!query.error || localPreview;
  const save = () => {
    if (blocked || !Number.isInteger(categoryId) || categoryId <= 0 || !Number.isInteger(order.lotId) || order.lotId <= 0) return;
    const draft = validateStockTagUpsideDraft(enabled, profitPercent, startDate);
    if (typeof draft === "string") return toast.error(draft);
    const expectedVersion = savedRule?.version ?? 0;
    if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0) return toast.error("规则版本无效，请重新读取后再保存");
    mutation.mutate({ ledgerId: 37, categoryId, lotId: order.lotId, ...draft, expectedVersion });
  };
  const currency = portfolioCurrency(order.symbol);
  const quote = (value: number | null | undefined) => value == null || !Number.isFinite(value)
    ? "待更新" : `${portfolioQuotePrefix(currency)}${value.toLocaleString("zh-CN", { maximumFractionDigits: 8 })}`;
  const threshold = (() => {
    const draft = validateStockTagUpsideDraft(enabled, profitPercent, startDate);
    if (typeof draft === "string") return null;
    try { return stockLotUpsideThreshold(order.executionPrice, draft.profitPercent); } catch { return null; }
  })();
  if (!canEdit || isViewingAs) return null;
  return <div role="tabpanel" id="stock-buy-upside-panel" aria-labelledby={labelledBy ?? "stock-buy-upside-tab"} className="space-y-3">
    {!hideValuationSummary && <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#FFF5F5] px-3 py-2 text-xs">
      <div><div className="text-[11px] text-gray-500">实际当前价 · {currency}</div><div className="mt-1 font-semibold">{quote(order.marketPrice)}</div></div>
      <div><div className="text-[11px] text-gray-500">止盈门槛 · {currency}</div><div className="mt-1 font-semibold text-[#C62828]">{quote(threshold)}</div></div>
    </div>}
    <label className="flex min-h-10 items-center justify-between gap-3 rounded-lg border border-[#F0DADA] px-3 text-sm">
      <span>启用止盈（超过设定盈利的部分不计入）</span>
      <input id="stock-upside-enabled" type="checkbox" role="switch" aria-checked={enabled} aria-label="启用止盈" checked={enabled}
        disabled={pending || loading} onChange={event => { if (!pending && !loading) setEnabled(event.target.checked); }}
        className="h-4 w-4 accent-[#C62828]" />
    </label>
    <div className="grid grid-cols-2 gap-3">
      <div><Label htmlFor="stock-upside-percent">盈利比例（超过X%不计入）</Label>
        <div className="relative mt-1"><Input id="stock-upside-percent" type="number" inputMode="decimal" min="0" max="10000" step="any"
          value={profitPercent} disabled={pending || loading}
          onChange={event => { if (!pending && !loading) setProfitPercent(event.target.value); }} className="pr-8" />
          <span aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-gray-500">%</span>
        </div>
      </div>
      <div><Label htmlFor="stock-upside-start-date">启用日期</Label>
        <Input id="stock-upside-start-date" type="date" value={startDate} disabled={pending || loading}
          onChange={event => { if (!pending && !loading) setStartDate(event.target.value); }} className="mt-1 min-w-0" />
      </div>
    </div>
    <div className="rounded-lg bg-[#FFF5F5] px-3 py-2 text-xs leading-5">
      <div>真实买入价 · {currency}：{quote(order.executionPrice)}</div>
      <div>止盈门槛 · {currency}：{threshold === null ? "待填写有效盈利比例或核验买入价" : quote(threshold)}</div>
      <div className="font-medium text-[#A42222]">盈利未超过门槛：全额计入；超过门槛：仅门槛以内计入，超过部分为无效金额（固定按0%计入）</div>
    </div>
    <div className="rounded-lg bg-[#FAF3ED] px-3 py-2 text-[11px] leading-5 text-gray-600">
      止盈与强平是两个独立开关：可以只设强平、只设止盈，或同时设置，互不覆盖。止盈门槛按真实买入价×(1+盈利比例/100)计算。
      <div className="mt-1">例如买入价100、盈利比例10%，门槛为110；最新价120时，100→110的10元盈利计入，110→120的10元盈利不计入。</div>
      <div className="mt-1">启用日期只控制适用范围，启用前计入口径不变。关闭后，当前盈利全部正常计入。</div>
      <div className="mt-1 font-medium text-[#A42222]">这是收益计入口径，不是实际卖出或保本承诺；不改变真实开仓价、当前价或单笔真实浮盈，不下单、不操作钱包。</div>
    </div>
    {savedRule && <div role="status" className="space-y-1 rounded-lg bg-red-50 p-2 text-[11px] leading-5 text-gray-600">
      <div className="font-medium text-[#A42222]">已保存止盈：{savedRule.enabled ? "已开启" : "未开启"}</div>
      <div>盈利比例：{savedRule.profitPercent.toLocaleString("zh-CN", { maximumFractionDigits: 8 })}%</div>
      <div>止盈门槛 · {currency}：{quote(savedRule.thresholdPrice)}</div>
      <div>启用日期：{savedRule.startDate ?? "未设置"}（北京时间）</div>
    </div>}
    {loading && <div role="status" className="text-xs text-gray-500">正在读取当前止盈规则…</div>}
    {query.error && !localPreview && <div role="alert" className="text-xs text-[#C62828]">止盈规则读取失败，请重新打开后再保存。</div>}
    {localPreview && <div role="status" className="text-xs font-medium text-[#A42222]">仅本地预览，不改正式账目</div>}
    {!localPreview && <div className="text-xs font-medium text-[#A42222]">保存会写入37号正式账目的止盈规则，并更新当前收益计入口径。</div>}
    <div className="flex gap-2">
      <Button variant="outline" className="flex-1" onClick={() => { if (!pending) onClose(); }} disabled={pending}>取消</Button>
      <Button className="flex-1 bg-[#D32F2F] hover:bg-[#B71C1C]" onClick={save} disabled={blocked}>
        {pending ? "保存中…" : "保存到正式账目"}
      </Button>
    </div>
  </div>;
}
