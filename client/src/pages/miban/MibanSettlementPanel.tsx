import { useState, type FormEvent } from "react";
import { d02FundingPolicyLabel, D02_RESPONSIBILITY_LABELS } from "@shared/miban-architecture-d02-policy";
import { D02PolicyFields, d02PolicyDraft, d02ParsePolicyDraft } from "./miban-architecture-d02-policy-fields";
import { BookOpen, ChevronDown, ShieldCheck } from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  settlementRegisterPaymentSchema,
  settlementReviewSchema,
  settlementRuleSchema,
  type SettlementDetailDTO,
  type SettlementStatus,
} from "@shared/miban-settlement";
import {
  phase2ButtonClass,
  phase2CardClass,
  phase2DateText,
  phase2DecimalText,
  phase2FailureText,
  phase2IdentityAllowed,
  phase2InputClass,
  phase2IsConflict,
  phase2ScopeKey,
  phase2ScopeReady,
  type MibanPhase2Scope,
} from "./mibanPhase2State";
import {
  Phase2GuardNotice,
  Phase2Loading,
  Phase2Notice,
  Phase2Pagination,
  Phase2QueryFailure,
} from "./mibanPhase2Ui";
import {
  phase2IsAuthorizationFailure,
  usePhase2AuthorizationFailure,
  usePhase2CommandLifetime,
} from "./mibanPhase2Hooks";
import { phase2SafeParse } from "./mibanPhase2Validation";

export type MibanSettlementPanelProps = {
  mode: "platform" | "supplier";
  ready: boolean;
  actorId: number | null;
  supplierId?: number;
  readonly?: boolean;
  onChanged?: () => void;
};
const statuses: Array<{ value: SettlementStatus | "all"; label: string }> = [
  { value: "all", label: "全部" },
  { value: "needs_review", label: "待核对" },
  { value: "pending_settlement", label: "待结算" },
  { value: "aftersale_hold", label: "售后暂缓" },
  { value: "external_payment_recorded", label: "已登记线下付款" },
  { value: "refunded", label: "已退款" },
];
const bearerLabels = {
  supplier: "商家承担",
  platform: "平台承担",
  shared: "双方承担",
  none: "无优惠承担",
} as const;

export function SettlementMoneyRows({ data }: { data: SettlementDetailDTO }) {
  return (
    <div className="space-y-3">
      {!data.assets.length && (
        <Phase2Notice>
          原币付款证据缺失，金额待核对；不能把商品人民币价格当作实收。
        </Phase2Notice>
      )}
      {data.assets.map((asset, index) => (
        <div
          key={`${asset.assetCode}:${asset.paymentEntryId}:${index}`}
          data-native-asset={asset.assetCode}
          className="min-w-0 space-y-1 rounded-xl bg-gray-50 p-3 text-xs leading-6"
        >
          <p className="break-all font-semibold text-gray-800">
            原币资产 · {asset.assetCode}
          </p>
          <p className="break-all">
            原币实收：{phase2DecimalText(asset.received)} {asset.assetCode}
          </p>
          <p className="break-all">
            原币退款：{phase2DecimalText(asset.refunded)} {asset.assetCode}
          </p>
          <p className="break-all">
            合同费用：{phase2DecimalText(asset.fee)}{" "}
            {asset.fee === null ? "" : asset.assetCode}
          </p>
          <p className="break-all font-semibold text-orange-700">
            原币应结：{phase2DecimalText(asset.payable)}{" "}
            {asset.payable === null ? "" : asset.assetCode}
          </p>
          <p className="break-all text-gray-400">
            付款流水引用：{asset.paymentEntryId || "待核对"} · 退款证据：
            {asset.refundEntryId || "未登记"}
          </p>
          {asset.referenceCny !== null && (
            <p className="break-all border-t border-gray-200 pt-1 text-gray-500">
              人民币参考估值：¥{phase2DecimalText(asset.referenceCny)}
              （非人民币实收，不参与跨币合计）
            </p>
          )}
        </div>
      ))}
      <div className="space-y-1 rounded-xl border border-gray-100 p-3 text-xs leading-6 text-gray-500">
        <p className="break-all">
          优惠前商品金额：¥{phase2DecimalText(data.originalCny)} · 成交价：¥
          {phase2DecimalText(data.saleCny)}
        </p>
        <p className="break-all">
          商品优惠：¥{phase2DecimalText(data.discountCny)} ·{" "}
          {data.discountBearer === null
            ? "承担方待核对"
            : bearerLabels[data.discountBearer]}
        </p>
        <p>{d02FundingPolicyLabel(data.rule?.rule)}</p>
        <p>以上是商品人民币价格口径，不等于本单实际人民币收入或原币应结。</p>
      </div>
      {data.recoveryRequired && (
        <Phase2Notice>
          已登记付款后的退款需线下核对扣回；系统不会自动扣回资金。
          {data.recoveryAssets.map((asset, index) => (
            <span
              key={`${asset.assetCode}:${index}`}
              className="block break-all"
            >
              待扣回：{phase2DecimalText(asset.amount)} {asset.assetCode}
            </span>
          ))}
        </Phase2Notice>
      )}
      {data.externalPayment && (
        <div className="space-y-1 rounded-xl bg-orange-50 p-3 text-xs leading-6 text-orange-800">
          <p>{data.externalPayment.label}</p>
          <p>{data.externalPayment.d24Verification ? "已独立复核／商家仅确认收到资料，未核验到账" : "旧记录：未独立复核（不追溯补成已审核）"}</p>
          <p className="break-all">
            证据引用：{data.externalPayment.evidenceReference}
          </p>
          <p className="whitespace-pre-wrap break-words">
            说明：{data.externalPayment.note}
          </p>
          <p>登记付款时间：{phase2DateText(data.externalPayment.paidAt)}</p>
          {data.externalPayment.assets.map((asset, index) => (
            <p key={`${asset.assetCode}:${index}`} className="break-all">
              登记原币：{phase2DecimalText(asset.amount)} {asset.assetCode}
            </p>
          ))}
          <p>仅为管理员登记外部证据，不是系统打款、提现或渠道到账验证。</p>
        </div>
      )}
    </div>
  );
}

function SettlementRuleEditor({
  supplierId,
  onChanged,
  onRevoked,
}: {
  supplierId: number;
  onChanged?: () => void;
  onRevoked: () => void;
}) {
  const query = trpc.mibanSettlement.adminGetRule.useQuery(
    { supplierId },
    { retry: false, refetchOnWindowFocus: true }
  );
  usePhase2AuthorizationFailure(query.error, onRevoked);
  const mutation = trpc.mibanSettlement.adminSaveRule.useMutation();
  const { gate, alive } = usePhase2CommandLifetime();
  const [draft, setDraft] = useState({
    feeRate: "",
    discountBearer: "",
    settlementTrigger: "",
    delayDays: "",
    contractReference: "",
    note: "",
  });
  const [fundingDraft, setFundingDraft] = useState(() => d02PolicyDraft());
  const [started, setStarted] = useState(false);
  const [version, setVersion] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revoked, setRevoked] = useState(false);
  function begin() {
    if (!query.data || query.error || query.isFetching) return;
    const rule = query.data.rule;
    setDraft({
      feeRate: rule?.feeRate ?? "",
      discountBearer: rule?.discountBearer ?? "",
      settlementTrigger: rule?.settlementTrigger ?? "",
      delayDays: rule ? String(rule.delayDays) : "",
      contractReference: rule?.contractReference ?? "",
      note: rule?.note ?? "",
    });
    setFundingDraft(d02PolicyDraft(rule?.fundingPolicy));
    setVersion(query.data.version);
    setStarted(true);
    setError("");
    setNotice("");
    setConflict(false);
    gate.current.clear();
  }
  async function refresh() {
    if (gate.current.pending) return;
    const result = await query.refetch();
    if (!alive.current || !result.data || result.error) return;
    setVersion(result.data.version);
    setConflict(false);
    gate.current.clear();
    setNotice(
      "已读取最新规则版本，草稿保留；请重新核对后保存。新规则只影响未来订单，不回算旧单。"
    );
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (
      gate.current.pending ||
      mutation.isPending ||
      busy ||
      revoked ||
      !query.data ||
      query.error ||
      query.isFetching ||
      version === null ||
      conflict ||
      query.data.version !== version
    )
      return;
    const funding = d02ParsePolicyDraft(fundingDraft);
    if (!funding.success) return setError(funding.error.issues.map(issue => issue.message).join("；"));
    const parsed = phase2SafeParse(settlementRuleSchema, {
      ...draft,
      delayDays: /^\d+$/.test(draft.delayDays)
        ? Number(draft.delayDays)
        : Number.NaN,
      feeBase: "net_native_received",
      discountTreatment: "included_in_sale_price_no_extra_payable",
      fundingPolicy: funding.data,
    });
    if (!parsed.success)
      return setError(
        parsed.error.issues.map(issue => issue.message).join("；")
      );
    const input = { supplierId, expectedVersion: version, rule: parsed.data };
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await gate.current.run(JSON.stringify(input), requestId =>
        mutation.mutateAsync({ ...input, requestId })
      );
      if (!result.skipped && alive.current) {
        setVersion(result.value.version);
        setStarted(false);
        setNotice(
          "合同规则已保存，仅适用于未来订单快照；未触发转账或旧单重算。"
        );
        void query.refetch();
        onChanged?.();
      }
    } catch (reason) {
      if (alive.current) {
        setError(phase2FailureText(reason));
        setConflict(phase2IsConflict(reason));
        setRevoked(phase2IsAuthorizationFailure(reason));
        if (phase2IsAuthorizationFailure(reason)) onRevoked();
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  if (revoked)
    return (
      <Phase2Notice error>
        当前规则授权已失效，已停止展示，请重新核验身份与商家授权。
      </Phase2Notice>
    );
  if (query.data && query.data.supplierId !== supplierId)
    return (
      <Phase2Notice error>
        合同规则作用域不一致，不展示旧商家规则，请重新核验授权。
      </Phase2Notice>
    );
  return (
    <div className={`${phase2CardClass} space-y-3`}>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <ShieldCheck className="h-4 w-4 text-orange-500" />
        商家 {supplierId} · 合同结算规则
      </h3>
      <p className="text-xs leading-6 text-gray-500">
        费率、优惠承担方、周期没有业务默认值。仅支持优惠已含成交价、不另增应付款的原币合同；另补贴或换币合同继续待核对。
      </p>
      {query.error ? (
        <Phase2QueryFailure
          title="合同规则"
          message={query.error.message}
          onRetry={() => void refresh()}
        />
      ) : !query.data ? (
        <Phase2Loading text="读取真实合同规则…" />
      ) : (
        <>
          <Phase2Notice>
            {query.data.rule
              ? `当前规则版本 ${query.data.version} · 合同引用 ${query.data.rule.contractReference}`
              : "尚未配置合同规则，不能按0费率或默认周期计算可付。"}
          </Phase2Notice>
          {!started ? (
            <button
              type="button"
              disabled={query.isFetching}
              className={`${phase2ButtonClass} w-full`}
              onClick={begin}
            >
              {query.data.rule ? "明确编辑未来订单规则" : "显式录入合同规则"}
            </button>
          ) : (
            <form onSubmit={save} className="space-y-3">
              <p className="text-xs text-gray-500">
                编辑版本 {version} · 服务端版本 {query.data.version}
              </p>
              <fieldset
                disabled={busy || mutation.isPending || query.isFetching}
                className="min-w-0 space-y-3"
              >
                <label className="block text-xs">
                  合同费率（比例，2%填0.02）
                  <input
                    aria-label="合同费率"
                    inputMode="decimal"
                    value={draft.feeRate}
                    onChange={e =>
                      setDraft(d => ({ ...d, feeRate: e.target.value }))
                    }
                    className={phase2InputClass}
                    maxLength={38}
                  />
                </label>
                <label className="block text-xs">
                  优惠承担方
                  <select
                    aria-label="优惠承担方"
                    value={draft.discountBearer}
                    onChange={e =>
                      setDraft(d => ({ ...d, discountBearer: e.target.value }))
                    }
                    className={phase2InputClass}
                  >
                    <option value="">请按合同选择</option>
                    {Object.entries(bearerLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-xs">
                  结算起算条件
                  <select
                    aria-label="结算起算条件"
                    value={draft.settlementTrigger}
                    onChange={e =>
                      setDraft(d => ({
                        ...d,
                        settlementTrigger: e.target.value,
                      }))
                    }
                    className={phase2InputClass}
                  >
                    <option value="">请按合同选择</option>
                    <option value="payment_saved">保存真实付款记录后</option>
                    <option value="receipt_confirmed">确认收货后</option>
                  </select>
                </label>
                <label className="block text-xs">
                  合同延迟天数（可显式填0）
                  <input
                    aria-label="合同延迟天数"
                    inputMode="numeric"
                    value={draft.delayDays}
                    onChange={e =>
                      setDraft(d => ({ ...d, delayDays: e.target.value }))
                    }
                    className={phase2InputClass}
                    maxLength={4}
                  />
                </label>
                <label className="block text-xs">
                  合同证据内部引用
                  <input
                    aria-label="合同证据内部引用"
                    value={draft.contractReference}
                    onChange={e =>
                      setDraft(d => ({
                        ...d,
                        contractReference: e.target.value,
                      }))
                    }
                    className={phase2InputClass}
                    maxLength={160}
                  />
                </label>
                <D02PolicyFields value={fundingDraft} onChange={setFundingDraft} />
                <label className="block text-xs">
                  规则核验说明
                  <textarea
                    aria-label="规则核验说明"
                    value={draft.note}
                    onChange={e =>
                      setDraft(d => ({ ...d, note: e.target.value }))
                    }
                    className={phase2InputClass}
                    maxLength={500}
                    rows={3}
                  />
                </label>
              </fieldset>
              {(conflict || query.data.version !== version) && (
                <Phase2Notice error>
                  版本冲突，请刷新最新规则后核对保留的草稿。
                </Phase2Notice>
              )}
              <button
                type="submit"
                disabled={
                  busy ||
                  mutation.isPending ||
                  query.isFetching ||
                  conflict ||
                  query.data.version !== version
                }
                className={`${phase2ButtonClass} w-full bg-[#FF6900] text-white`}
              >
                {busy ? "保存中…" : "确认保存未来订单规则"}
              </button>
              <button
                type="button"
                disabled={busy || mutation.isPending}
                className={`${phase2ButtonClass} w-full`}
                onClick={() => void refresh()}
              >
                刷新版本并保留草稿
              </button>
            </form>
          )}
        </>
      )}
      {error && <Phase2Notice error>{error} 输入已保留。</Phase2Notice>}
      {notice && <Phase2Notice>{notice}</Phase2Notice>}
    </div>
  );
}

function SettlementDetail({
  id,
  scope,
  readonly,
  onChanged,
  onRevoked,
}: {
  id: number;
  scope: MibanPhase2Scope;
  readonly: boolean;
  onChanged?: () => void;
  onRevoked: () => void;
}) {
  const [revoked, setRevoked] = useState(false);
  const admin = trpc.mibanSettlement.adminDetail.useQuery(
    { id },
    { enabled: scope.mode === "platform" && !revoked, retry: false }
  );
  const mine = trpc.mibanSettlement.myDetail.useQuery(
    { id, supplierId: scope.supplierId ?? 0 },
    { enabled: scope.mode === "supplier" && !revoked, retry: false }
  );
  const query = scope.mode === "platform" ? admin : mine;
  usePhase2AuthorizationFailure(query.error, onRevoked);
  const review = trpc.mibanSettlement.adminReview.useMutation();
  const register =
    trpc.mibanSettlement.adminRegisterExternalPayment.useMutation();
  const { gate, alive } = usePhase2CommandLifetime();
  const [evidenceReference, setEvidence] = useState("");
  const [note, setNote] = useState("");
  const [paidAt, setPaidAt] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const data = query.data;
  const canWrite =
    scope.mode === "platform" &&
    !readonly &&
    !revoked &&
    !!data &&
    !data.readOnly &&
    !query.error &&
    !query.isFetching &&
    !busy &&
    !review.isPending &&
    !register.isPending &&
    !conflict;
  async function refresh() {
    if (gate.current.pending) return;
    const result = await query.refetch();
    if (alive.current && result.data && !result.error) {
      setConflict(false);
      gate.current.clear();
      setNotice("最新账本版本已读取，证据输入保留，请重新核验后提交。");
    }
  }
  async function command(
    action: "confirm_snapshot" | "flag_review" | "register"
  ) {
    if (!canWrite || !data || gate.current.pending) return;
    const base = {
      id: data.id,
      expectedVersion: data.version,
      evidenceReference,
      note,
    };
    // Shared schemas validate the exact API body. Native amounts come only from this ledger snapshot.
    const requestIdForValidation = "00000000-0000-4000-8000-000000000001";
    const payment = phase2SafeParse(settlementRegisterPaymentSchema, {
      ...base,
      requestId: requestIdForValidation,
      paidAt,
      assets: data.assets
        .filter(asset => phase2DecimalText(asset.payable) !== "0")
        .map(asset => ({
          assetCode: asset.assetCode,
          amount: asset.payable ?? "",
        })),
    });
    const checked = phase2SafeParse(settlementReviewSchema, {
      ...base,
      requestId: requestIdForValidation,
      action: action === "register" ? "confirm_snapshot" : action,
    });
    if (action === "register" ? !payment.success : !checked.success) {
      const issues =
        action === "register"
          ? !payment.success
            ? payment.error.issues
            : []
          : !checked.success
            ? checked.error.issues
            : [];
      setError(
        issues?.map(issue => issue.message).join("；") ||
          "证据输入无效，请核对。"
      );
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await gate.current.run(
        JSON.stringify([
          scope.actorId,
          action,
          base,
          action === "register" && payment.success
            ? { paidAt, assets: payment.data.assets }
            : null,
        ]),
        requestId => {
          if (action === "register" && payment.success)
            return register.mutateAsync({ ...payment.data, requestId });
          if (action !== "register" && checked.success)
            return review.mutateAsync({ ...checked.data, requestId });
          return Promise.reject(new Error("证据校验失败"));
        }
      );
      if (!result.skipped && alive.current) {
        setNotice(
          action === "register"
            ? "外部付款证据已登记；非系统打款，未核验渠道到账。"
            : "审核证据已保存；这不是付款或退款操作。"
        );
        void query.refetch();
        onChanged?.();
      }
    } catch (reason) {
      if (alive.current) {
        setError(phase2FailureText(reason));
        setConflict(phase2IsConflict(reason));
        setRevoked(phase2IsAuthorizationFailure(reason));
        if (phase2IsAuthorizationFailure(reason)) onRevoked();
      }
    } finally {
      if (alive.current) setBusy(false);
    }
  }
  if (revoked)
    return (
      <Phase2Notice error>
        当前访问授权已失效，已清屏，请重新确认身份及当前商家授权。
      </Phase2Notice>
    );
  if (query.error)
    return (
      <Phase2QueryFailure
        title="账本详情"
        message={query.error.message}
        onRetry={() => void refresh()}
      />
    );
  if (!data) return <Phase2Loading text="读取真实账本详情…" />;
  if (
    data.id !== id ||
    (scope.mode === "supplier" && data.supplierId !== scope.supplierId)
  )
    return (
      <Phase2Notice error>
        账本作用域不一致，已停止展示，请重新读取当前商家账本。
      </Phase2Notice>
    );
  return (
    <div className="space-y-3 border-t border-gray-100 pt-3">
      <p className="break-words text-xs leading-6 text-gray-500">
        法定卖家快照：{data.seller.legalName || "待核对"} · 档案版本{" "}
        {data.seller.profileVersion ?? "待核对"} · 账本版本 {data.version}
      </p>
      <p className="text-xs text-gray-500">
        可结算时间：{phase2DateText(data.eligibleAt)}
        （仍需服务端核验售后和规则）
      </p>
      {data.reviewReasons.map((reason, index) => (
        <Phase2Notice key={index}>{reason}</Phase2Notice>
      ))}
      <SettlementMoneyRows data={data} />
      <div className="space-y-1 text-xs leading-6 text-gray-500">
        <p>
          订单规则快照：
          {data.rule?.rule
            ? `版本 ${data.rule.version} · 费率比例 ${data.rule.rule.feeRate} · 延迟 ${data.rule.rule.delayDays} 天`
            : "未配置 / 待核对，禁止套用后来规则回算"}
        </p>
        {data.rule?.rule && (
          <>
            <p className="break-all">
              合同引用：{data.rule.rule.contractReference}
            </p>
            <p>{d02FundingPolicyLabel(data.rule.rule)}</p>
            {data.rule.rule.fundingPolicy && <div className="space-y-1 break-words">
              <p>资金负责人：商家用户 {data.rule.rule.fundingPolicy.supplierResponsibleId} · 平台督办用户 {data.rule.rule.fundingPolicy.platformSupervisorId}</p>
              <p>运费：{D02_RESPONSIBILITY_LABELS[data.rule.rule.fundingPolicy.freightResponsibility]} · 佣金差额：{D02_RESPONSIBILITY_LABELS[data.rule.rule.fundingPolicy.commissionDifferenceResponsibility]} · 待扣回：{D02_RESPONSIBILITY_LABELS[data.rule.rule.fundingPolicy.recoveryResponsibility]}</p>
              <p>每 {data.rule.rule.fundingPolicy.buyerFeedbackHours} 小时人工反馈（不是退款截止）；资金受限交平台问题工单，不自动补钱或追回。</p>
            </div>}
            <p>
              起算条件：
              {data.rule.rule.settlementTrigger === "payment_saved"
                ? "付款记录保存"
                : "确认收货"}{" "}
              · {bearerLabels[data.rule.rule.discountBearer]}
            </p>
          </>
        )}
      </div>
      {(readonly || scope.mode === "supplier" || data.readOnly) && (
        <Phase2Notice>
          当前账本只读。商家不能修改规则、审核或登记付款；此页不提供转账、分账、提现或钱包充值。
        </Phase2Notice>
      )}
      {scope.mode === "platform" && !readonly && !data.readOnly && (
        <div className="space-y-3">
          <label className="block text-xs">
            审核 / 付款证据内部引用
            <input
              aria-label={`账本 ${id} 证据引用`}
              value={evidenceReference}
              disabled={busy}
              onChange={e => setEvidence(e.target.value)}
              maxLength={160}
              className={phase2InputClass}
            />
          </label>
          <label className="block text-xs">
            核验说明
            <textarea
              aria-label={`账本 ${id} 核验说明`}
              value={note}
              disabled={busy}
              onChange={e => setNote(e.target.value)}
              maxLength={500}
              rows={3}
              className={phase2InputClass}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!canWrite}
              className={phase2ButtonClass}
              onClick={() => void command("confirm_snapshot")}
            >
              确认可靠快照
            </button>
            <button
              type="button"
              disabled={!canWrite}
              className={phase2ButtonClass}
              onClick={() => void command("flag_review")}
            >
              标记待核对
            </button>
          </div>
          {data.status === "pending_settlement" &&
            !data.externalPayment &&
            !data.recoveryRequired && (
              <>
                <label className="block text-xs">
                  实际线下付款时间（ISO8601含时区）
                  <input
                    aria-label={`账本 ${id} 线下付款时间`}
                    placeholder="例如 2026-11-28T15:00:00+08:00"
                    value={paidAt}
                    disabled={busy}
                    onChange={e => setPaidAt(e.target.value)}
                    className={phase2InputClass}
                    maxLength={40}
                  />
                </label>
                <Phase2Notice>
                  外付须转到本商家的周期对账单：双方确认版本后登记凭证，由另一位平台本人复核，再由不同商家本人确认收到资料，最后统一逐单登记。此操作不打款、不核验渠道到账；旧记录保留为未独立复核。
                </Phase2Notice>
                <button
                  type="button"
                  disabled={true}
                  className={`${phase2ButtonClass} w-full`}
                  onClick={() => void command("register")}
                  aria-disabled="true"
                >
                  登记线下付款证据（非系统打款）
                </button>
              </>
            )}
          {conflict && (
            <button
              type="button"
              disabled={busy}
              className={`${phase2ButtonClass} w-full`}
              onClick={() => void refresh()}
            >
              刷新账本版本并保留输入
            </button>
          )}
        </div>
      )}
      {error && <Phase2Notice error>{error} 输入已保留。</Phase2Notice>}
      {notice && <Phase2Notice>{notice}</Phase2Notice>}
      {scope.mode === "platform" && !!data.audits.length && (
        <details className="text-xs leading-6">
          <summary className="min-h-11 cursor-pointer text-gray-500">
            查看审核审计
          </summary>
          {data.audits.map((audit, index) => (
            <p
              key={index}
              className="break-words border-t border-gray-100 py-2"
            >
              {audit.action} · 操作人 {audit.actorId} ·{" "}
              {phase2DateText(audit.createdAt)} ·{" "}
              {audit.evidenceReference || "无证据引用"} ·{" "}
              {audit.note || "无说明"}
            </p>
          ))}
        </details>
      )}
    </div>
  );
}

function SettlementWorkspace({
  mode,
  supplierId,
  readonly = false,
  onChanged,
  ...identity
}: MibanSettlementPanelProps) {
  const scope: MibanPhase2Scope = { mode, supplierId, ...identity };
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<SettlementStatus | undefined>();
  const [expanded, setExpanded] = useState<number | null>(null);
  const [revoked, setRevoked] = useState(false);
  const input = {
    page,
    pageSize: 20,
    status,
    ...(supplierId ? { supplierId } : {}),
  };
  const admin = trpc.mibanSettlement.adminList.useQuery(input, {
    enabled: mode === "platform" && !revoked,
    retry: false,
    refetchOnWindowFocus: true,
  });
  const mine = trpc.mibanSettlement.myList.useQuery(
    { ...input, supplierId: supplierId ?? 0 },
    {
      enabled: mode === "supplier" && !revoked,
      retry: false,
      refetchOnWindowFocus: true,
    }
  );
  const query = mode === "platform" ? admin : mine;
  function changed() {
    void query.refetch();
    onChanged?.();
  }
  if (revoked)
    return (
      <Phase2Notice error>
        当前账本授权已失效，整个面板已清屏，请重新核验本人身份与商家授权。
      </Phase2Notice>
    );
  if (
    supplierId &&
    query.data?.items.some(item => item.supplierId !== supplierId)
  )
    return (
      <Phase2Notice error>
        账本返回作用域不一致，不展示旧商家记录，请重新核验授权。
      </Phase2Notice>
    );
  return (
    <section
      aria-label={mode === "platform" ? "平台应结账本" : "商家应结账本"}
      className="min-w-0 space-y-3"
    >
      <div className={`${phase2CardClass} space-y-3`}>
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <BookOpen className="h-4 w-4 text-orange-500" />
          {mode === "platform" ? "平台应结账本" : "商家应结账本（只读）"}
        </h2>
        <p className="text-xs leading-6 text-gray-500">
          按订单卖家快照和真实原币付款证据核算。销售额不等于应结，多资产不合成假人民币余额。
        </p>
        <div className="flex flex-wrap gap-2" aria-label="账本状态筛选">
          {statuses.map(item => (
            <button
              type="button"
              key={item.value}
              aria-pressed={(status ?? "all") === item.value}
              className={`${phase2ButtonClass} ${(status ?? "all") === item.value ? "bg-orange-50" : ""}`}
              onClick={() => {
                setStatus(item.value === "all" ? undefined : item.value);
                setPage(1);
                setExpanded(null);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>
      {mode === "platform" &&
        !readonly &&
        (supplierId ? (
          <SettlementRuleEditor
            key={supplierId}
            supplierId={supplierId}
            onChanged={changed}
            onRevoked={() => setRevoked(true)}
          />
        ) : (
          <Phase2Notice>
            如需录入合同规则，请先在管理工作台明确选择商家；不会默认代选或批量认领历史订单。
          </Phase2Notice>
        ))}
      {query.error ? (
        <Phase2QueryFailure
          title="应结账本"
          message={query.error.message}
          onRetry={() => void query.refetch()}
        />
      ) : !query.data ? (
        <Phase2Loading text="读取真实原币账本…" />
      ) : (
        <>
          {query.isFetching && (
            <Phase2Notice>正在核对最新账本，写操作暂不可用。</Phase2Notice>
          )}
          {!query.data.items.length && (
            <p
              className={`${phase2CardClass} py-8 text-center text-xs leading-6 text-gray-500`}
            >
              当前筛选暂无已创建账本。历史订单不会批量回填，缺规则或证据请核对；无记录不代表可结余额为零。
            </p>
          )}
          {query.data.items.map(item => (
            <article key={item.id} className={`${phase2CardClass} space-y-3`}>
              <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
                <p className="break-all text-sm font-semibold">
                  {item.orderNo || "订单编号待核对"}
                </p>
                <span className="rounded-lg bg-orange-50 px-2 py-1 text-xs text-orange-700">
                  {item.statusLabel}
                </span>
              </div>
              <p className="break-words text-xs text-gray-500">
                商家：{item.seller.legalName || "待核对"} · 版本 {item.version}
              </p>
              <SettlementMoneyRows data={item} />
              <button
                type="button"
                className={`${phase2ButtonClass} w-full`}
                aria-expanded={expanded === item.id}
                onClick={() =>
                  setExpanded(value => (value === item.id ? null : item.id))
                }
              >
                <ChevronDown className="h-4 w-4" />
                {expanded === item.id ? "收起账本详情" : "读取详情 / 合同快照"}
              </button>
              {expanded === item.id && (
                <SettlementDetail
                  key={item.id}
                  id={item.id}
                  scope={scope}
                  readonly={readonly || query.isFetching}
                  onChanged={changed}
                  onRevoked={() => setRevoked(true)}
                />
              )}
            </article>
          ))}
          <Phase2Pagination
            page={query.data.page}
            pageSize={query.data.pageSize}
            total={query.data.total}
            busy={query.isFetching}
            onPage={value => {
              setPage(value);
              setExpanded(null);
            }}
          />
        </>
      )}
    </section>
  );
}

export default function MibanSettlementPanel(props: MibanSettlementPanelProps) {
  const scope: MibanPhase2Scope = props;
  const identity = trpc.auth.me.useQuery(undefined, {
    enabled: phase2ScopeReady(scope),
    retry: false,
    refetchOnMount: false,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
  });
  if (!phase2ScopeReady(scope)) return <Phase2GuardNotice />;
  if (identity.error)
    return (
      <Phase2Notice error>
        本人身份读取失败：{identity.error.message}
        。已停止展示旧账本，请重新核验授权。
      </Phase2Notice>
    );
  if (!phase2IdentityAllowed(scope, identity)) return <Phase2GuardNotice />;
  return <SettlementWorkspace key={phase2ScopeKey(scope)} {...props} />;
}
export { MibanSettlementPanel };
