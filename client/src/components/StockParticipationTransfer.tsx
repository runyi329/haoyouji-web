import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  isCryptoPortfolioSymbol,
  isValidCryptoPortfolioQuantity,
  portfolioQuantityUnit,
  type PortfolioCurrency,
} from "@shared/portfolio-instruments";
import type {
  StockTransferCreateInput,
  StockTransferInput,
  StockTransferPreview,
} from "@shared/stock-participation-transfer";
import {
  deriveStockTransferPercentage,
  deriveStockTransferMarketValue,
} from "@shared/stock-transfer-percentage";
import {
  deriveStockTransferRecipientSummary,
  type StockTransferRecipientHolding,
} from "@shared/stock-transfer-recipient-summary";

export interface StockParticipationTransferProps {
  ledgerId: 37;
  categoryId: number;
  lotId: number;
  fromUserId: number;
  fromName: string;
  symbol: string;
  stockName: string;
  currency: PortfolioCurrency;
  /** 来源成员当前真实剩余份额，不能传入批次未分配数量或观察数量。 */
  availableQuantity: number;
  /** 提供整笔持仓真实数量时按整笔的整数百分比转让；未提供兼容旧数量模式。 */
  totalQuantity?: number;
  /** 同批次真实已保存持仓；undefined 表示数据不可用，不能用父页面草稿代替。 */
  recipientHoldings?: readonly StockTransferRecipientHolding[];
  /** 现金真实人民币汇率；缺失时仅人民币市值留空，禁止估算汇率。 */
  cnyRate?: number | null;
  marketPrice: number | null;
  quoteAsOf: string | null;
  members: { userId: number; name: string }[];
  canManage: boolean;
  disabled?: boolean;
  disabledReason?: string;
  /** 仅展开前准备父页面状态；false 取消展开，不保存或修改真实数据。 */
  onBeforeExpand?: () => boolean;
  /** 接入成员底部两列 grid：操作条位于右列，展开内容跨完整两列。 */
  compact?: boolean;
  onTransferred?: () => Promise<void> | void;
}

const numberText = (value: number): string =>
  Number.isFinite(value)
    ? value.toLocaleString("zh-CN", {
        useGrouping: false,
        maximumFractionDigits: 20,
      })
    : "—";
const marketValueText = (value: number | null): string =>
  value !== null && Number.isFinite(value)
    ? value.toLocaleString("zh-CN", {
        useGrouping: false,
        maximumFractionDigits: 2,
      })
    : "—";
const quantityText = (value: number | null): string =>
  value !== null && Number.isFinite(value)
    ? value.toLocaleString("zh-CN", {
        useGrouping: false,
        maximumFractionDigits: 8,
      })
    : "—";
const costText = (value: number | null): string =>
  value !== null && Number.isFinite(value)
    ? value.toLocaleString("zh-CN", {
        useGrouping: false,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : "—";
const dateText = (value: string): string => {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("zh-CN", {
        timeZone: "Asia/Shanghai",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }).format(date)
    : "时间待服务器确认";
};
const initialPrice = (price: number | null): string =>
  price !== null && Number.isFinite(price) && price > 0
    ? numberText(price)
    : "";

/** 权限在调用任何 hooks 之前隔离；scope 改变会卸载旧表单和异步回执。 */
export default function StockParticipationTransfer(
  props: StockParticipationTransferProps
) {
  if (!props.canManage || props.ledgerId !== 37) return null;
  return (
    <TransferPanel
      key={`${props.ledgerId}:${props.categoryId}:${props.lotId}:${props.fromUserId}:${props.symbol}:${props.currency}`}
      {...props}
    />
  );
}

function TransferPanel(props: StockParticipationTransferProps) {
  const {
    ledgerId,
    categoryId,
    lotId,
    fromUserId,
    fromName,
    symbol,
    stockName,
    currency,
    availableQuantity,
    totalQuantity,
    recipientHoldings,
    cnyRate = null,
    marketPrice,
    quoteAsOf,
    members,
    disabled,
    disabledReason,
    onBeforeExpand,
    compact = false,
    onTransferred,
  } = props;
  const id = useId();
  const history = trpc.ledger.getStockParticipationTransfers.useQuery(
    { ledgerId, categoryId, lotId },
    { enabled: props.canManage, retry: false }
  );
  const previewMutation =
    trpc.ledger.previewStockParticipationTransfer.useMutation();
  const createMutation =
    trpc.ledger.createStockParticipationTransfer.useMutation();
  const [expanded, setExpanded] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [recipient, setRecipient] = useState("");
  const [quantity, setQuantity] = useState("");
  const [percentageText, setPercentageText] = useState("");
  const [price, setPrice] = useState(() => initialPrice(marketPrice));
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<StockTransferPreview | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const previewInput = useRef<StockTransferInput | null>(null);
  const requestId = useRef<string | null>(null);
  const inFlight = useRef(false);
  const revision = useRef(0);
  const mounted = useRef(true);
  const currentPermission = useRef(false);
  const ready =
    history.data?.schemaReady === true &&
    history.data.canManage === true &&
    !history.isError;
  currentPermission.current = ready && !disabled && props.canManage;
  const isCrypto = isCryptoPortfolioSymbol(symbol);
  const unit = portfolioQuantityUnit(symbol);
  const recipients = members.filter(member => member.userId !== fromUserId);
  const pending = busy || previewMutation.isPending || createMutation.isPending;
  const hasAvailable =
    Number.isFinite(availableQuantity) &&
    (isCrypto ? availableQuantity >= 1e-8 : availableQuantity > 1e-8);
  const percentageMode = totalQuantity !== undefined;
  const percentage = percentageMode
    ? deriveStockTransferPercentage(
        totalQuantity,
        availableQuantity,
        percentageText
      )
    : null;
  const displayQuantity = percentageMode
    ? (percentage?.quantity ?? null)
    : quantity.trim() &&
        Number.isFinite(Number(quantity)) &&
        Number(quantity) > 0 &&
        Number(Number(quantity).toFixed(8)) === Number(quantity) &&
        Number(quantity) <= availableQuantity
      ? Number(quantity)
      : null;
  const marketValue = deriveStockTransferMarketValue(
    displayQuantity,
    price,
    cnyRate
  );
  const recipientSummary = deriveStockTransferRecipientSummary({
    holdings: recipientHoldings,
    totalQuantity,
    recipientUserId: recipient ? Number(recipient) : null,
    transferQuantity: displayQuantity,
    transferPriceText: price,
    cnyRate,
  });
  const canStepPercentage =
    /^\d+$/.test(percentageText) && percentage?.valid === true;

  function changePercentage(next: string) {
    invalidatePreview();
    // 保留粘贴的坏输入并明确验证；绝不自动钳制到最大比例。
    setPercentageText(next);
  }

  function invalidatePreview() {
    revision.current += 1;
    previewInput.current = null;
    requestId.current = null;
    setPreview(null);
    setExpired(false);
    setError("");
    setMessage("");
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      revision.current += 1;
    };
  }, []);

  // 外部真实持仓/份额/报价/成员或只读状态改变，也必须重新取得服务器预览。
  const memberScope = JSON.stringify(
    members.map(member => [member.userId, member.name])
  );
  const recipientHoldingsScope = JSON.stringify(recipientHoldings);
  useEffect(() => {
    invalidatePreview();
  }, [
    availableQuantity,
    totalQuantity,
    cnyRate,
    marketPrice,
    quoteAsOf,
    memberScope,
    recipientHoldingsScope,
    disabled,
    ready,
  ]);

  useEffect(() => {
    if (!preview) return;
    const remaining = Date.parse(preview.expiresAt) - Date.now();
    if (!Number.isFinite(remaining) || remaining <= 0) {
      setExpired(true);
      return;
    }
    const timer = setTimeout(
      () => setExpired(true),
      Math.min(remaining, 2_147_483_647)
    );
    return () => clearTimeout(timer);
  }, [preview]);

  function buildInput(): StockTransferInput {
    const toUserId = Number(recipient);
    if (!recipients.some(member => member.userId === toUserId))
      throw new Error("请选择其他账本成员作为接收人");
    // 所有提交重新执行共享验证，仍发送既有 quantity 协议。
    const checkedPercentage = percentageMode
      ? deriveStockTransferPercentage(
          totalQuantity,
          availableQuantity,
          percentageText
        )
      : null;
    if (
      percentageMode &&
      (!checkedPercentage?.valid || checkedPercentage.quantity === null)
    )
      throw new Error(
        checkedPercentage?.error || "请输入有效的整笔持仓整数转让比例"
      );
    const amount = percentageMode
      ? checkedPercentage!.quantity!
      : Number(quantity);
    if (
      (!percentageMode && !quantity.trim()) ||
      !Number.isFinite(amount) ||
      amount <= (isCrypto ? 0 : 1e-8)
    )
      throw new Error("请输入有效的转让数量");
    if (isCrypto && !isValidCryptoPortfolioQuantity(amount))
      throw new Error("数字币数量最多 8 位小数，最小 0.00000001 币");
    if (Number(amount.toFixed(8)) !== amount)
      throw new Error("转让数量最多支持 8 位小数，请调整后确认");
    if (!hasAvailable || amount > availableQuantity)
      throw new Error(
        "转让数量不能超过来源成员的当前剩余份额，未分配份额不能转让"
      );
    const transferPrice = Number(price);
    if (!price.trim() || !Number.isFinite(transferPrice) || transferPrice <= 0)
      throw new Error("请输入大于 0 的原币转让价");
    if (Number(transferPrice.toFixed(8)) !== transferPrice)
      throw new Error("转让价最多支持 8 位小数，请调整后确认");
    if (percentageMode) {
      const checkedValue = deriveStockTransferMarketValue(
        amount,
        price,
        cnyRate
      );
      if (checkedValue.nativeValue === null)
        throw new Error(checkedValue.error || "请输入有效的原币转让价");
    }
    return {
      ledgerId,
      categoryId,
      lotId,
      fromUserId,
      toUserId,
      quantity: amount,
      transferPrice,
      ...(note.trim() ? { note: note.trim() } : {}),
    };
  }

  async function handlePreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || pending || !currentPermission.current) return;
    invalidatePreview();
    let input: StockTransferInput;
    try {
      input = buildInput();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "请核对转让输入");
      return;
    }
    const version = revision.current;
    inFlight.current = true;
    setBusy(true);
    try {
      const result = await previewMutation.mutateAsync(input);
      if (
        !mounted.current ||
        revision.current !== version ||
        !currentPermission.current
      )
        return;
      // 不接受错误来源/接收人或错误资产的旧预览。
      if (
        result.fromUserId !== fromUserId ||
        result.toUserId !== input.toUserId ||
        result.symbol !== symbol ||
        result.currency !== currency ||
        result.quantity !== input.quantity ||
        result.transferPrice !== input.transferPrice ||
        !result.previewToken ||
        !Number.isFinite(Date.parse(result.expiresAt))
      )
        throw new Error("服务器预览与当前转让不匹配，请重新预览");
      previewInput.current = input;
      setPreview(result);
      setExpired(Date.parse(result.expiresAt) <= Date.now());
    } catch (cause) {
      if (mounted.current && revision.current === version) {
        const readonlyMessage =
          "此链接仅用于查看新布局，尚未发布保存修复，不会写入正式账目";
        setError(
          cause instanceof Error && cause.message === readonlyMessage
            ? readonlyMessage
            : "预览失败，请核对输入和权限后重试"
        );
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  async function handleConfirm() {
    if (
      inFlight.current ||
      pending ||
      !currentPermission.current ||
      !preview ||
      !previewInput.current
    )
      return;
    if (expired || Date.parse(preview.expiresAt) <= Date.now()) {
      setExpired(true);
      setError("");
      return;
    }
    const version = revision.current;
    inFlight.current = true;
    setBusy(true);
    setError("");
    let created = false;
    try {
      // 只为同一个已确认预览生成一次；网络失败重试仍用同一个 requestId。
      requestId.current ??= crypto.randomUUID();
      const input: StockTransferCreateInput = {
        ...previewInput.current,
        previewToken: preview.previewToken,
        requestId: requestId.current,
      };
      await createMutation.mutateAsync(input);
      created = true;
      // 外部份额刷新可能已使 revision 失效，但不能丢弃已经成功的提交回执。
      if (mounted.current) {
        invalidatePreview();
        setRecipient("");
        setQuantity("");
        setPercentageText("");
        setPrice(initialPrice(marketPrice));
        setNote("");
        setMessage("转让成功。仅更新份额，不自动操作钱包或卖出。");
      }
      const refreshes = await Promise.allSettled([
        Promise.resolve().then(() => history.refetch()),
        Promise.resolve().then(() => onTransferred?.()),
      ]);
      if (
        mounted.current &&
        refreshes.some(result => result.status === "rejected")
      )
        setMessage(
          "转让已成功，但部分数据刷新失败，请手动刷新；请勿重复提交。"
        );
    } catch {
      if (mounted.current && revision.current === version && !created)
        setError(
          "提交未确认成功，输入已保留；请重试同一请求。如预览已过期，请重新预览。"
        );
    } finally {
      inFlight.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const inputClass =
    "min-w-0 w-full rounded border border-gray-200 bg-white px-2 py-1.5 text-xs text-gray-800 disabled:bg-gray-50";
  const fullWidthClass = compact ? "col-span-full " : "";
  const actionClass =
    "inline-flex h-7 shrink-0 items-center gap-0.5 whitespace-nowrap px-1 text-[10px] text-gray-600 disabled:opacity-50";
  const summaryClass =
    "min-w-0 max-w-full rounded border border-gray-200 bg-white p-2 text-gray-700";
  const summaryGridClass = "mt-1 grid min-w-0 grid-cols-3 gap-x-2 gap-y-1";
  const summaryValueClass = "min-w-0 [overflow-wrap:anywhere]";
  const records = ready
    ? (history.data?.records
        .filter(
          record =>
            record.ledgerId === ledgerId &&
            record.categoryId === categoryId &&
            record.lotId === lotId &&
            (record.fromUserId === fromUserId || record.toUserId === fromUserId)
        )
        .slice()
        .sort((a, b) => Date.parse(b.effectiveAt) - Date.parse(a.effectiveAt))
        .slice(0, 10) ?? [])
    : [];

  if (history.data?.canManage === false && !history.isError)
    return (
      <p className={`${fullWidthClass}text-xs text-gray-500`}>
        当前无份额转让管理权限
      </p>
    );

  return (
    <div
      className={
        compact ? "contents text-xs" : "min-w-0 w-full max-w-full text-xs"
      }
      data-stock-transfer-scope={`${ledgerId}:${categoryId}:${lotId}:${fromUserId}`}
    >
      <div
        className={`${compact ? "col-start-2 " : ""}flex min-w-0 items-center justify-end gap-1`}
        data-stock-transfer-actions
      >
        <button
          type="button"
          aria-label={`${expanded ? "收起" : "展开"}${fromName}的份额转让`}
          aria-expanded={expanded}
          aria-controls={`${id}-panel`}
          className={actionClass}
          disabled={pending}
          onClick={() => {
            if (inFlight.current || pending) return;
            if (!expanded && onBeforeExpand?.() === false) return;
            setExpanded(!expanded);
            invalidatePreview();
          }}
        >
          转让
          <ChevronDown
            aria-hidden="true"
            className={`h-3 w-3${expanded ? " rotate-180" : ""}`}
          />
        </button>
        {ready && (
          <button
            type="button"
            aria-label={`${historyExpanded ? "收起" : "展开"}${fromName}的转让记录`}
            aria-expanded={historyExpanded}
            aria-controls={`${id}-history`}
            className={actionClass}
            onClick={() => setHistoryExpanded(!historyExpanded)}
          >
            转让记录
            <ChevronDown
              aria-hidden="true"
              className={`h-3 w-3${historyExpanded ? " rotate-180" : ""}`}
            />
          </button>
        )}
      </div>
      {history.isLoading && (
        <p role="status" className={`${fullWidthClass}py-1 text-gray-500`}>
          正在核验转让功能…
        </p>
      )}
      {history.isError && (
        <div role="alert" className={`${fullWidthClass}py-1 text-red-600`}>
          无法核验转让权限或历史。
          <button
            type="button"
            className="ml-1 underline"
            onClick={() => {
              void history.refetch();
            }}
          >
            重试
          </button>
        </div>
      )}
      {!history.isError && history.data?.schemaReady === false && (
        <p role="status" className={`${fullWidthClass}py-1 text-gray-500`}>
          份额转让功能尚未启用
        </p>
      )}
      {expanded && ready && (
        <div
          id={`${id}-panel`}
          className={`${fullWidthClass}min-w-0 max-w-full rounded border border-gray-200 bg-gray-50/60 p-2`}
        >
          <p className="break-words text-gray-600">
            {stockName} · {symbol} · {currency}
          </p>
          <p className="mt-1 break-words text-gray-500">
            来源：{fromName}；当前可转 {numberText(availableQuantity)} {unit}
            。仅限该成员真实剩余份额。
          </p>
          {disabled && (
            <p role="status" className="mt-1 text-gray-500">
              {disabledReason || "当前只读，可查看转让记录"}
            </p>
          )}
          {!hasAvailable && (
            <p role="status" className="mt-1 text-gray-500">
              该成员暂无可转让份额；批次未分配份额不可转让
            </p>
          )}
          <form onSubmit={handlePreview} className="mt-2 space-y-2">
            <fieldset
              disabled={pending || disabled || !hasAvailable}
              className="min-w-0 space-y-2"
            >
              <div>
                <label
                  htmlFor={`${id}-recipient`}
                  className="mb-1 block text-gray-600"
                >
                  接收人
                </label>
                <select
                  id={`${id}-recipient`}
                  className={inputClass}
                  value={recipient}
                  onChange={event => {
                    invalidatePreview();
                    setRecipient(event.target.value);
                  }}
                >
                  <option value="">请选择其他成员</option>
                  {recipients.map(member => (
                    <option key={member.userId} value={member.userId}>
                      {member.name}
                    </option>
                  ))}
                </select>
              </div>
              {recipient && (
                <section
                  className={summaryClass}
                  aria-label="原有持仓（当前批次，只读）"
                  aria-readonly="true"
                  data-readonly="true"
                  data-stock-transfer-recipient-existing
                >
                  <h4 className="font-medium">原有持仓（当前批次）</h4>
                  {recipientSummary.status === "unavailable" ? (
                    <p className="mt-1 break-words text-[11px] text-gray-500">
                      原持仓数据暂不可用
                    </p>
                  ) : recipientSummary.existingQuantity === 0 ? (
                    <p className="mt-1 break-words text-[11px] text-gray-500">
                      当前批次暂无真实持仓
                    </p>
                  ) : null}
                  <dl className={summaryGridClass}>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-gray-500">原比例</dt>
                      <dd
                        className={summaryValueClass}
                        aria-readonly="true"
                        data-readonly="true"
                        data-stock-transfer-recipient-existing-percentage
                        data-value-exact={
                          recipientSummary.existingPercentage ?? ""
                        }
                      >
                        {quantityText(recipientSummary.existingPercentage)}
                        {recipientSummary.existingPercentage !== null && "%"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-gray-500">原数量</dt>
                      <dd
                        className={summaryValueClass}
                        aria-readonly="true"
                        data-readonly="true"
                        data-stock-transfer-recipient-existing-quantity
                        data-value-exact={
                          recipientSummary.existingQuantity ?? ""
                        }
                      >
                        {quantityText(recipientSummary.existingQuantity)} {unit}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="break-words text-[11px] text-gray-500">
                        {recipientSummary.segments.length > 1
                          ? "原参考均价"
                          : "个人入场价"}
                      </dt>
                      <dd
                        className={summaryValueClass}
                        aria-readonly="true"
                        data-readonly="true"
                        data-stock-transfer-recipient-existing-price
                        data-value-exact={
                          recipientSummary.existingEntryPrice ?? ""
                        }
                      >
                        {quantityText(recipientSummary.existingEntryPrice)}{" "}
                        {currency}
                      </dd>
                    </div>
                    <div className="col-span-full min-w-0 [overflow-wrap:anywhere]">
                      <dt className="inline text-[11px] text-gray-500">
                        原入场金额：
                      </dt>
                      <dd
                        className="inline"
                        aria-readonly="true"
                        data-readonly="true"
                        data-stock-transfer-recipient-existing-cost
                        data-value-exact={recipientSummary.existingCost ?? ""}
                      >
                        {costText(recipientSummary.existingCost)} {currency}
                      </dd>
                    </div>
                  </dl>
                  {recipientSummary.segments.length > 1 && (
                    <div className="mt-2 min-w-0 border-t border-gray-200 pt-1">
                      <p className="break-words text-[11px] text-gray-500">
                        原持仓分段（保留各段原入场价）
                      </p>
                      <ul className="mt-1 min-w-0 space-y-1">
                        {recipientSummary.segments.map((segment, index) => {
                          const segmentPercentage =
                            totalQuantity !== undefined &&
                            Number.isFinite(totalQuantity) &&
                            totalQuantity > 0
                              ? (segment.remainingQuantity / totalQuantity) *
                                100
                              : null;
                          return (
                            <li
                              key={segment.id ?? index}
                              className="min-w-0 border-t border-gray-100 pt-1 first:border-t-0 first:pt-0"
                              aria-label={`原持仓第${index + 1}段（只读）`}
                              aria-readonly="true"
                              data-readonly="true"
                              data-stock-transfer-recipient-segment
                            >
                              <dl className="grid min-w-0 grid-cols-3 gap-x-2 gap-y-1 text-[11px]">
                                <div className="min-w-0">
                                  <dt className="text-gray-500">原数量</dt>
                                  <dd
                                    className={summaryValueClass}
                                    aria-readonly="true"
                                    data-readonly="true"
                                    data-stock-transfer-recipient-segment-quantity
                                    data-value-exact={segment.remainingQuantity}
                                  >
                                    {quantityText(segment.remainingQuantity)}{" "}
                                    {unit}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="text-gray-500">原比例</dt>
                                  <dd
                                    className={summaryValueClass}
                                    aria-readonly="true"
                                    data-readonly="true"
                                    data-stock-transfer-recipient-segment-percentage
                                    data-value-exact={segmentPercentage ?? ""}
                                  >
                                    {quantityText(segmentPercentage)}
                                    {segmentPercentage !== null && "%"}
                                  </dd>
                                </div>
                                <div className="min-w-0">
                                  <dt className="text-gray-500">原入场价</dt>
                                  <dd
                                    className={summaryValueClass}
                                    aria-readonly="true"
                                    data-readonly="true"
                                    data-stock-transfer-recipient-segment-price
                                    data-value-exact={segment.entryPrice}
                                  >
                                    {quantityText(segment.entryPrice)}{" "}
                                    {currency}
                                  </dd>
                                </div>
                                <div className="col-span-full min-w-0 [overflow-wrap:anywhere]">
                                  <dt className="inline text-gray-500">
                                    开始时间：
                                  </dt>
                                  <dd
                                    className="inline"
                                    aria-readonly="true"
                                    data-readonly="true"
                                    data-stock-transfer-recipient-segment-date
                                  >
                                    {segment.startDate || "暂未提供"}
                                    {segment.transferEntryAt &&
                                      `；转入生效：${dateText(String(segment.transferEntryAt))}（北京时间）`}
                                  </dd>
                                </div>
                              </dl>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}
                </section>
              )}
              <h4 className="text-xs font-medium text-gray-600">本次转让</h4>
              {percentageMode ? (
                <div>
                  <div className="mb-1 flex min-w-0 items-center justify-between gap-2">
                    <label
                      htmlFor={`${id}-percentage`}
                      className="text-gray-600"
                    >
                      转让比例（整笔持仓）
                    </label>
                    <button
                      type="button"
                      className="min-h-10 shrink-0 px-2 text-gray-600 underline disabled:opacity-50"
                      disabled={!percentage || percentage.maxPercentage < 1}
                      onClick={() =>
                        changePercentage(String(percentage!.maxPercentage))
                      }
                    >
                      最大
                    </button>
                  </div>
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      aria-label="减少转让比例1%"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-gray-300 bg-white disabled:opacity-40"
                      disabled={
                        !canStepPercentage || percentage!.percentage! <= 1
                      }
                      onClick={() =>
                        changePercentage(String(percentage!.percentage! - 1))
                      }
                    >
                      <Minus aria-hidden="true" className="h-5 w-5" />
                    </button>
                    <div className="relative min-w-0 flex-1">
                      <input
                        id={`${id}-percentage`}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        min={1}
                        max={percentage?.maxPercentage ?? 0}
                        step={1}
                        pattern="[0-9]+"
                        className={`${inputClass} min-h-11 pr-7 text-center text-base`}
                        value={percentageText}
                        data-stock-transfer-percentage
                        data-value-exact={
                          percentage?.valid ? percentage.percentage : ""
                        }
                        aria-invalid={
                          !percentage?.valid && percentageText !== ""
                        }
                        aria-describedby={`${id}-percentage-help`}
                        onChange={event => changePercentage(event.target.value)}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
                      >
                        %
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="增加转让比例1%"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded border border-gray-300 bg-white disabled:opacity-40"
                      disabled={
                        !percentage ||
                        percentage.maxPercentage < 1 ||
                        (percentageText !== "" &&
                          (!canStepPercentage ||
                            percentage.percentage! >= percentage.maxPercentage))
                      }
                      onClick={() =>
                        changePercentage(
                          percentageText === ""
                            ? "1"
                            : String(percentage!.percentage! + 1)
                        )
                      }
                    >
                      <Plus aria-hidden="true" className="h-5 w-5" />
                    </button>
                  </div>
                  <p
                    id={`${id}-percentage-help`}
                    className="mt-1 break-words text-[11px] text-gray-500"
                  >
                    来源当前持有
                    {numberText(percentage?.availablePercentage ?? NaN)}%；
                    每1%对应{numberText(percentage?.quantityPerPercent ?? NaN)}
                    {unit}。
                    <br />
                    仅接受整数，最小1%，每次增减1%；最大可用整数比例
                    {percentage?.maxPercentage ?? 0}%。
                    {percentage &&
                      percentage.maxPercentage < 1 &&
                      "不足1%，不能按整1%转让；不足整1%的余量不包含在“最大”中。"}
                  </p>
                  {!percentage?.valid && (
                    <p
                      className="mt-1 text-[11px] text-red-600"
                      data-stock-transfer-percentage-error
                    >
                      {percentage?.error || "请输入有效的整数转让比例"}
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <div className="mb-1 flex min-w-0 items-center justify-between gap-2">
                    <label htmlFor={`${id}-quantity`} className="text-gray-600">
                      转让数量（{unit}）
                    </label>
                    <button
                      type="button"
                      className="shrink-0 text-gray-600 underline"
                      onClick={() => {
                        invalidatePreview();
                        setQuantity(numberText(availableQuantity));
                      }}
                    >
                      全部
                    </button>
                  </div>
                  <input
                    id={`${id}-quantity`}
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    className={inputClass}
                    value={quantity}
                    aria-describedby={`${id}-quantity-help`}
                    onChange={event => {
                      invalidatePreview();
                      setQuantity(event.target.value);
                    }}
                  />
                  <p
                    id={`${id}-quantity-help`}
                    className="mt-1 text-[11px] text-gray-500"
                  >
                    可部分或全部转让
                    {isCrypto ? "；最多 8 位小数，最小 0.00000001 币" : ""}
                  </p>
                </div>
              )}
              <div>
                <label
                  htmlFor={`${id}-price`}
                  className="mb-1 block text-gray-600"
                >
                  转让价（{currency} / {unit}）
                </label>
                <input
                  id={`${id}-price`}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  className={inputClass}
                  value={price}
                  aria-describedby={`${id}-quote`}
                  onChange={event => {
                    invalidatePreview();
                    setPrice(event.target.value);
                  }}
                />
                <p
                  id={`${id}-quote`}
                  className="mt-1 break-words text-[11px] text-gray-500"
                >
                  {initialPrice(marketPrice)
                    ? `默认行情价 ${numberText(marketPrice!)} ${currency}，管理员可覆盖`
                    : "暂无行情价，请管理员填写原币价格"}
                  <br />
                  报价时间：
                  {quoteAsOf
                    ? `${dateText(quoteAsOf)}（北京时间）`
                    : "暂未提供"}
                </p>
              </div>
              <div
                className="min-w-0 rounded border border-gray-200 bg-white p-2"
                aria-label="转让数量与市值（只读）"
              >
                <dl className="space-y-1 break-words">
                  <div>
                    <dt className="inline text-gray-500">转让数量：</dt>
                    <dd
                      className="inline"
                      aria-readonly="true"
                      data-readonly="true"
                      data-stock-transfer-quantity
                      data-value-exact={displayQuantity ?? ""}
                    >
                      {quantityText(displayQuantity)} {unit}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-gray-500">转让市值（原币）：</dt>
                    <dd
                      className="inline"
                      aria-readonly="true"
                      data-readonly="true"
                      data-stock-transfer-market-value
                      data-value-exact={marketValue.nativeValue ?? ""}
                    >
                      {marketValueText(marketValue.nativeValue)} {currency}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-gray-500">
                      转让市值（人民币）：
                    </dt>
                    <dd
                      className="inline"
                      aria-readonly="true"
                      data-readonly="true"
                      data-stock-transfer-cny-value
                      data-value-exact={marketValue.cnyValue ?? ""}
                    >
                      {marketValueText(marketValue.cnyValue)} CNY
                    </dd>
                  </div>
                </dl>
                {displayQuantity === null && (
                  <p className="mt-1 text-[11px] text-red-600">
                    {percentageMode
                      ? "请先填写有效的整数转让比例"
                      : "请先填写有效的转让数量"}
                    ，市值暂无法计算。
                  </p>
                )}
                {marketValue.error && (
                  <p
                    className="mt-1 text-[11px] text-red-600"
                    data-stock-transfer-market-value-error
                  >
                    {marketValue.error}
                  </p>
                )}
                {marketValue.nativeValue !== null &&
                  (!Number.isFinite(cnyRate) ||
                    cnyRate === null ||
                    cnyRate <= 0) && (
                    <p
                      className="mt-1 text-[11px] text-gray-500"
                      data-stock-transfer-market-value-error
                    >
                      缺少现金真实人民币汇率，仅显示原币市值；人民币市值暂无法计算。
                    </p>
                  )}
                <p className="mt-1 text-[11px] text-gray-500">
                  市值 = 转让数量 × 新转让价；不是盈亏，不扣钱包。
                </p>
              </div>
              {recipient && (
                <section
                  className={summaryClass}
                  aria-label="接收后汇总（参考，只读）"
                  aria-readonly="true"
                  data-readonly="true"
                  data-stock-transfer-recipient-combined
                >
                  <h4 className="font-medium">接收后汇总（参考）</h4>
                  <dl className={summaryGridClass}>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-gray-500">合计比例</dt>
                      <dd
                        className={summaryValueClass}
                        aria-readonly="true"
                        data-readonly="true"
                        data-stock-transfer-recipient-combined-percentage
                        data-value-exact={
                          recipientSummary.combinedPercentage ?? ""
                        }
                      >
                        {quantityText(recipientSummary.combinedPercentage)}
                        {recipientSummary.combinedPercentage !== null && "%"}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-gray-500">合计数量</dt>
                      <dd
                        className={summaryValueClass}
                        aria-readonly="true"
                        data-readonly="true"
                        data-stock-transfer-recipient-combined-quantity
                        data-value-exact={
                          recipientSummary.combinedQuantity ?? ""
                        }
                      >
                        {quantityText(recipientSummary.combinedQuantity)} {unit}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[11px] text-gray-500">参考均价</dt>
                      <dd
                        className={summaryValueClass}
                        aria-readonly="true"
                        data-readonly="true"
                        data-stock-transfer-recipient-combined-price
                        data-value-exact={
                          recipientSummary.combinedEntryPrice ?? ""
                        }
                      >
                        {quantityText(recipientSummary.combinedEntryPrice)}{" "}
                        {currency}
                      </dd>
                    </div>
                    <div className="col-span-full min-w-0 [overflow-wrap:anywhere]">
                      <dt className="inline text-[11px] text-gray-500">
                        合计入场金额（原币）：
                      </dt>
                      <dd
                        className="inline"
                        aria-readonly="true"
                        data-readonly="true"
                        data-stock-transfer-recipient-combined-cost
                        data-value-exact={recipientSummary.combinedCost ?? ""}
                      >
                        {costText(recipientSummary.combinedCost)} {currency}
                      </dd>
                    </div>
                    <div className="col-span-full min-w-0 [overflow-wrap:anywhere]">
                      <dt className="inline text-[11px] text-gray-500">
                        合计入场金额（人民币）：
                      </dt>
                      <dd
                        className="inline"
                        aria-readonly="true"
                        data-readonly="true"
                        data-stock-transfer-recipient-combined-cny-cost
                        data-value-exact={
                          recipientSummary.combinedCostCny ?? ""
                        }
                      >
                        {costText(recipientSummary.combinedCostCny)} CNY
                      </dd>
                    </div>
                  </dl>
                  {recipientSummary.status === "unavailable" ? (
                    <p className="mt-1 break-words text-[11px] text-gray-500">
                      原持仓数据暂不可用，接收后汇总暂无法计算。
                    </p>
                  ) : recipientSummary.error ? (
                    <p className="mt-1 break-words text-[11px] text-gray-500">
                      {recipientSummary.error}
                    </p>
                  ) : null}
                  {recipientSummary.status !== "unavailable" &&
                    (displayQuantity === null ||
                      marketValue.nativeValue === null) && (
                      <p className="mt-1 break-words text-[11px] text-gray-500">
                        请先填写有效的{percentageMode ? "转让比例" : "转让数量"}
                        和原币转让价。
                      </p>
                    )}
                  {recipientSummary.combinedCost !== null &&
                    recipientSummary.combinedCostCny === null &&
                    (cnyRate === null ||
                      !Number.isFinite(cnyRate) ||
                      cnyRate <= 0) && (
                      <p className="mt-1 break-words text-[11px] text-gray-500">
                        缺少现金真实人民币汇率，人民币入场金额暂无法计算。
                      </p>
                    )}
                  <p className="mt-1 break-words text-[11px] text-gray-500">
                    入场金额为成本基准，不是按市场价计算的市值。
                    <br />
                    参考均价仅用于汇总展示，原持仓与本次转入仍分段记账。
                  </p>
                </section>
              )}
              <p className="text-[11px] text-gray-500">
                确认时生效，不回填历史；生效时间由服务器当前时间确定。
              </p>
              <div>
                <label
                  htmlFor={`${id}-note`}
                  className="mb-1 block text-gray-600"
                >
                  备注（可选）
                </label>
                <textarea
                  id={`${id}-note`}
                  rows={2}
                  maxLength={500}
                  className={`${inputClass} resize-none`}
                  value={note}
                  onChange={event => {
                    invalidatePreview();
                    setNote(event.target.value);
                  }}
                />
              </div>
              <button
                type="submit"
                className="min-h-8 rounded border border-gray-300 bg-white px-3 text-gray-700 disabled:opacity-50"
              >
                {pending && !preview ? "正在预览…" : "预览转让"}
              </button>
            </fieldset>
          </form>
          {preview && (
            <section
              aria-label="转让确认摘要"
              className="mt-2 min-w-0 rounded border border-gray-300 bg-white p-2 text-gray-700"
            >
              <h4 className="font-medium">请再次核对并确认</h4>
              <dl className="mt-1 space-y-1 break-words">
                <div>
                  <dt className="inline text-gray-500">转让双方：</dt>
                  <dd className="inline">
                    {preview.fromName} → {preview.toName}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-gray-500">数量：</dt>
                  <dd className="inline">
                    {numberText(preview.quantity)} {unit}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-gray-500">原币价格：</dt>
                  <dd className="inline">
                    {numberText(preview.transferPrice)} {preview.currency} /{" "}
                    {unit}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-gray-500">来源剩余：</dt>
                  <dd className="inline">
                    {numberText(preview.fromRemainingBefore)} →{" "}
                    {numberText(preview.fromRemainingAfter)} {unit}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-gray-500">接收人剩余：</dt>
                  <dd className="inline">
                    {numberText(preview.toRemainingBefore)} →{" "}
                    {numberText(preview.toRemainingAfter)} {unit}
                  </dd>
                </div>
                <div>
                  <dt className="inline text-gray-500">原币收益：</dt>
                  <dd className="inline">
                    {numberText(preview.rawRealizedPnl)} {preview.currency}
                    ；计入 {numberText(preview.countedRealizedPnl)}{" "}
                    {preview.currency}；折合{" "}
                    {numberText(preview.realizedPnlCny)} CNY
                  </dd>
                </div>
                <div>
                  <dt className="inline text-gray-500">服务器预览时间：</dt>
                  <dd className="inline">
                    {dateText(preview.effectiveAt)}（北京时间）
                  </dd>
                </div>
                <div>
                  <dt className="inline text-gray-500">结算日期：</dt>
                  <dd className="inline">{preview.settlementDate}</dd>
                </div>
              </dl>
              <p className="mt-1 text-[11px] text-gray-500">
                最终以确认时服务器当前时间生效，不回填历史。
              </p>
              {expired ? (
                <p role="alert" className="mt-1 text-red-600">
                  预览已过期，请重新预览
                </p>
              ) : (
                <p className="mt-1 text-[11px] text-gray-500">
                  预览有效至 {dateText(preview.expiresAt)}（北京时间）
                </p>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={pending || disabled || expired || !hasAvailable}
                  onClick={() => {
                    void handleConfirm();
                  }}
                  className="min-h-8 rounded border border-gray-400 bg-white px-3 text-gray-800 disabled:opacity-50"
                >
                  {pending ? "正在提交…" : "确认转让"}
                </button>
                <button
                  type="button"
                  disabled={pending}
                  onClick={invalidatePreview}
                  className="min-h-8 px-2 text-gray-500 disabled:opacity-50"
                >
                  取消确认
                </button>
              </div>
            </section>
          )}
        </div>
      )}
      {error && ready && (
        <p
          role="alert"
          className={`${fullWidthClass}mt-1 break-words text-red-600`}
        >
          {error}
        </p>
      )}
      {message && (
        <p
          role="status"
          className={`${fullWidthClass}mt-1 break-words text-gray-600`}
        >
          {message}
        </p>
      )}
      {ready && historyExpanded && (
        <section
          id={`${id}-history`}
          aria-label={`${fromName}的转让记录`}
          className={`${fullWidthClass}min-w-0 max-w-full text-gray-500`}
        >
          {records.length === 0 ? (
            <p className="py-1">暂无该成员的转让记录</p>
          ) : (
            <table className="w-full table-fixed border-collapse text-[11px]">
              <caption className="sr-only">
                {fromName}在当前批次的最近转让记录
              </caption>
              <thead>
                <tr className="border-b border-gray-200 text-left">
                  <th scope="col" className="w-[34%] py-1 font-normal">
                    双方
                  </th>
                  <th scope="col" className="w-[30%] py-1 font-normal">
                    数量 / 原币价
                  </th>
                  <th scope="col" className="py-1 font-normal">
                    生效时间
                  </th>
                </tr>
              </thead>
              <tbody>
                {records.map(record => (
                  <tr
                    key={record.id}
                    className="border-b border-gray-100 align-top"
                  >
                    <td className="break-words py-1 pr-1">
                      {record.fromName}
                      <br />→ {record.toName}
                    </td>
                    <td className="break-words py-1 pr-1">
                      {numberText(record.quantity)} {unit}
                      <br />
                      {numberText(record.transferPrice)} {record.currency}
                    </td>
                    <td className="break-words py-1">
                      {dateText(record.effectiveAt)}
                      <br />
                      <span className="text-[10px]">北京时间</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}
    </div>
  );
}
