import { useState } from "react";
import { StockTagDownsideRulePanel, type StockLotDownsideRuleSaveDraft, type StockLotDownsideRuleView } from "./StockTagDownsideRulePanel";
import { StockTagUpsideRulePanel } from "./StockTagUpsideRulePanel";
import type { EditableStockBuyOrder } from "./StockTagBuyEditDialog";

type Props = {
  categoryId: number;
  order: EditableStockBuyOrder;
  canEdit: boolean;
  readOnlyPreview?: boolean;
  isViewingAs?: boolean;
  onClose: () => void;
  onPendingChange?: (pending: boolean) => void;
  currentMarketPrice?: number | null;
  currentCountedPrice?: number | null;
  hideValuationSummary?: boolean;
  onPreviewDownsideChange?: (lotId: number, rule: StockLotDownsideRuleSaveDraft) => Promise<void> | void;
  previewDownsideRule?: StockLotDownsideRuleView | null;
};

/** One settings surface, two independent switches: downside and take-profit never overwrite each other. */
export function StockLotRiskSettingsPanel(props: Props) {
  const [kind, setKind] = useState<"downside" | "upside">("downside");
  const [downsidePending, setDownsidePending] = useState(false);
  const [upsidePending, setUpsidePending] = useState(false);
  if (!props.canEdit || props.isViewingAs) return null;
  const pending = downsidePending || upsidePending;
  return <div className="space-y-3">
    <div role="tablist" aria-label="设置内容：强平或止盈" className="grid grid-cols-2 gap-1 rounded-lg bg-[#FAF3ED] p-1">
      <button id="stock-risk-downside-tab" type="button" role="tab" aria-selected={kind === "downside"}
        aria-controls={kind === "downside" ? "stock-buy-downside-panel" : undefined}
        disabled={pending} onClick={() => { if (!pending) setKind("downside"); }}
        className={`rounded-md py-2 text-sm font-medium ${kind === "downside" ? "bg-[#C62828] text-white" : "text-gray-600"}`}>强平</button>
      <button id="stock-risk-upside-tab" type="button" role="tab" aria-selected={kind === "upside"}
        aria-controls={kind === "upside" ? "stock-buy-upside-panel" : undefined}
        disabled={pending} onClick={() => { if (!pending) setKind("upside"); }}
        className={`rounded-md py-2 text-sm font-medium ${kind === "upside" ? "bg-[#C62828] text-white" : "text-gray-600"}`}>止盈</button>
    </div>
    {kind === "downside" ? <StockTagDownsideRulePanel {...props} labelledBy="stock-risk-downside-tab" onPendingChange={next => {
      setDownsidePending(next);
      props.onPendingChange?.(next || upsidePending);
    }} /> : <StockTagUpsideRulePanel {...props} labelledBy="stock-risk-upside-tab" onPendingChange={next => {
      setUpsidePending(next);
      props.onPendingChange?.(next || downsidePending);
    }} />}
  </div>;
}
