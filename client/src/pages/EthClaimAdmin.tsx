/**
 * ETH 时间认领后台参数（52 号账本管理员）。
 * 风控参数只在此页展示，不在客户认领页展示；保存后由服务端校验并立即生效。
 */
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { trpc } from "@/lib/trpc";
import {
  ETH_CLAIM_PRICE_SOURCE_LABEL,
  type EthClaimConfig,
  type EthClaimPriceSourceId,
} from "@shared/eth-claim";
import {
  ErrorPanel,
  LoadingPanel,
  Toggle,
  fmtAmount,
  fmtDateTime,
  fmtPctRatio,
  isAmountDraft,
  isIntDraft,
  type AdminStateData,
} from "./EthClaimShared";

interface QtyTierDraft {
  min: string;
  max: string;
  entryPct: string;
}

interface FormState {
  settleTimeUtc: string;
  minPay: string;
  maxPay: string;
  withdrawMin: string;
  stdEntryPct: string;
  stdMaxQty: string;
  expEntryPct: string;
  expMaxQty: string;
  expPerUser: string;
  qtyTiers: QtyTierDraft[];
  safetyEnabled: boolean;
  sources: EthClaimPriceSourceId[];
  minSources: string;
  pauseDeviationPct: string;
  realHedgeRatio: string;
  reservePctMin: string;
  reservePctMax: string;
  platformMaxClaims: string;
  singleStandardMaxQty: string;
  dailyReconcile: boolean;
  kycRequired: boolean;
}

function pctToInput(pct: string): string {
  const n = Number(pct);
  if (!Number.isFinite(n)) return "";
  return String(Number((n * 100).toFixed(6)));
}

function toForm(config: EthClaimConfig): FormState {
  return {
    settleTimeUtc: config.product.settleTimeUtc,
    minPay: config.product.minPay,
    maxPay: config.product.maxPay ?? "",
    withdrawMin: config.product.withdrawMin,
    stdEntryPct: pctToInput(config.tiers.standard.entryPct),
    stdMaxQty: String(config.tiers.standard.maxQty),
    expEntryPct: pctToInput(config.tiers.experience.entryPct),
    expMaxQty: String(config.tiers.experience.maxQty),
    expPerUser: String(config.access.experienceMaxPerUser),
    qtyTiers: config.qtyTiers.map(t => ({ min: String(t.min), max: String(t.max), entryPct: pctToInput(t.entryPct) })),
    safetyEnabled: config.safetyLine.enabled,
    sources: config.price.sources.slice(),
    minSources: String(config.price.minSources),
    pauseDeviationPct: pctToInput(config.price.pauseDeviationPct),
    realHedgeRatio: config.risk.realHedgeRatio,
    reservePctMin: pctToInput(config.risk.reservePctMin),
    reservePctMax: pctToInput(config.risk.reservePctMax),
    platformMaxClaims: String(config.risk.platformMaxClaims),
    singleStandardMaxQty: String(config.risk.singleStandardMaxQty),
    dailyReconcile: config.risk.dailyReconcile,
    kycRequired: config.risk.kycRequired,
  };
}

function pctFromInput(value: string, label: string): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 100) throw new Error(`${label}须为 0 到 100 的百分比`);
  return String(Math.round(n * 10_000) / 1_000_000);
}

function intFromInput(value: string, label: string): number {
  if (!/^\d{1,7}$/.test(value)) throw new Error(`${label}须为整数`);
  return Number(value);
}

function decimalFromInput(value: string, label: string, allowEmpty = false): string | null {
  if (allowEmpty && value.trim() === "") return null;
  if (!isAmountDraft(value) || value.trim() === "" || !/^\d/.test(value)) throw new Error(`${label}格式无效`);
  return value;
}

function fromForm(f: FormState): EthClaimConfig {
  return {
    product: {
      settleTimeUtc: f.settleTimeUtc,
      minPay: decimalFromInput(f.minPay, "单笔最低付款") as string,
      withdrawMin: decimalFromInput(f.withdrawMin, "最低提现金额") as string,
      maxPay: decimalFromInput(f.maxPay, "单笔付款上限", true),
      autoSettleAfterDays: null,
    },
    tiers: {
      standard: { entryPct: pctFromInput(f.stdEntryPct, "标准档入场比例"), maxQty: intFromInput(f.stdMaxQty, "标准档最大数量") },
      experience: { entryPct: pctFromInput(f.expEntryPct, "体验档入场比例"), maxQty: intFromInput(f.expMaxQty, "体验档最大数量") },
    },
    qtyTiers: f.qtyTiers.map((row, i) => ({
      min: intFromInput(row.min, `档位第 ${i + 1} 行下限`),
      max: intFromInput(row.max, `档位第 ${i + 1} 行上限`),
      entryPct: pctFromInput(row.entryPct, `档位第 ${i + 1} 行入场比例`),
    })),
    safetyLine: { enabled: f.safetyEnabled, mode: "autoTerminate" },
    price: {
      sources: f.sources.slice(),
      aggregate: "median",
      pauseDeviationPct: pctFromInput(f.pauseDeviationPct, "单源偏差暂停阈值"),
      minSources: intFromInput(f.minSources, "最少可用行情源"),
    },
    risk: {
      realHedgeRatio: decimalFromInput(f.realHedgeRatio, "真实 ETH 仓位比例") as string,
      reservePctMin: pctFromInput(f.reservePctMin, "准备金比例下限"),
      reservePctMax: pctFromInput(f.reservePctMax, "准备金比例上限"),
      platformMaxClaims: intFromInput(f.platformMaxClaims, "平台认领总量上限"),
      singleStandardMaxQty: intFromInput(f.singleStandardMaxQty, "单客户标准档上限"),
      dailyReconcile: f.dailyReconcile,
      kycRequired: f.kycRequired,
    },
    access: { experienceMaxPerUser: intFromInput(f.expPerUser, "单客户体验档上限") },
  };
}

const SETTLE_REASON: Record<string, string> = {
  done: "今日已结算",
  running: "结算进行中",
  paused: "行情异常，结算暂停",
  not_due: "未到结算时间",
  busy: "结算进行中",
  price_unavailable: "行情不可用",
  retry_wait: "等待自动重试",
  partial: "部分认领结算失败，将自动重试",
  error: "结算异常",
};

function Section({ title, children, hint }: { title: string; children: ReactNode; hint?: string }) {
  return (
    <section className="ec-panel p-4">
      <h3 className="text-[14px] font-semibold" style={{ color: "var(--ec-gold)" }}>{title}</h3>
      {hint && <p className="mt-1 text-[11px]" style={{ color: "var(--ec-muted)" }}>{hint}</p>}
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function Field({ label, value, onChange, suffix, hint, mode = "decimal" }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  hint?: string;
  mode?: "decimal" | "int" | "time";
}) {
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-[13px]" style={{ color: "var(--ec-text)" }}>{label}</span>
        <div className="ec-input flex h-9 w-[150px] items-center px-2.5">
          <input
            aria-label={label}
            inputMode={mode === "int" ? "numeric" : "decimal"}
            value={value}
            onChange={(e) => {
              const v = e.target.value;
              if (mode === "int" ? isIntDraft(v) : mode === "time" ? /^[\d:]{0,5}$/.test(v) : isAmountDraft(v)) onChange(v);
            }}
            className="ec-num h-full min-w-0 flex-1 bg-transparent text-right text-[14px] font-semibold outline-none"
            style={{ color: "var(--ec-text)" }}
          />
          {suffix && <span className="ml-1 text-[12px]" style={{ color: "var(--ec-muted)" }}>{suffix}</span>}
        </div>
      </div>
      {hint && <p className="mt-1 text-[11px]" style={{ color: "var(--ec-muted)" }}>{hint}</p>}
    </div>
  );
}

export default function EthClaimAdmin({ ledgerId: _ledgerId, onBack: _onBack }: { ledgerId: number; onBack: () => void }) {
  const adminQ = trpc.ethClaim.adminState.useQuery(undefined, { retry: 1, refetchInterval: 30_000 });
  const utils = trpc.useUtils();
  const [form, setForm] = useState<FormState | null>(null);
  const saveMut = trpc.ethClaim.saveConfig.useMutation({
    onSuccess: () => {
      toast.success("参数已保存");
      setForm(null);
      utils.ethClaim.adminState.invalidate();
      utils.ethClaim.overview.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const settleMut = trpc.ethClaim.runSettlement.useMutation({
    onSuccess: (res) => {
      if (res.ran) toast.success(`结算完成：处理 ${res.processed ?? 0} 个认领，价格 ${res.price ?? "--"}`);
      else toast.info(`未执行结算：${SETTLE_REASON[res.reason] ?? res.reason}`);
      utils.ethClaim.adminState.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const data = adminQ.data as AdminStateData | undefined;
  useEffect(() => {
    if (data && !form) setForm(toForm(data.config));
  }, [data, form]);

  if (adminQ.isLoading) return <LoadingPanel text="加载参数" />;
  if (adminQ.error) return <ErrorPanel message={adminQ.error.message} onRetry={() => adminQ.refetch()} />;
  if (!data || !form) return <ErrorPanel message="参数加载失败" onRetry={() => adminQ.refetch()} />;

  const update = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm(prev => (prev ? { ...prev, [key]: value } : prev));
  const updateTier = (index: number, patch: Partial<QtyTierDraft>) => {
    setForm(prev => prev ? { ...prev, qtyTiers: prev.qtyTiers.map((row, i) => (i === index ? { ...row, ...patch } : row)) } : prev);
  };
  const toggleSource = (id: EthClaimPriceSourceId) => {
    setForm(prev => prev ? { ...prev, sources: prev.sources.includes(id) ? prev.sources.filter(s => s !== id) : [...prev.sources, id] } : prev);
  };
  const handleSave = () => {
    try {
      const config = fromForm(form);
      saveMut.mutate({ config });
    } catch (error: any) {
      toast.error(error?.message || "参数格式错误");
    }
  };

  const openQty = data.stats.openClaims.reduce((sum, r) => sum + Number(r.qty || 0), 0);
  const openBalance = data.stats.openClaims.reduce((sum, r) => sum + Number(r.balance || 0), 0);
  const openCount = data.stats.openClaims.reduce((sum, r) => sum + Number(r.cnt || 0), 0);

  return (
    <div className="space-y-4">
      <div className="rounded-xl px-3 py-2 text-[12px]" style={{ color: "var(--ec-warn)", backgroundColor: "rgba(245,165,36,0.1)" }}>
        参数保存后立即生效，修改入场比例与安全线不影响已创建的认领。
      </div>

      <Section title="产品与金额" hint="结算时间按 UTC，每日一次；单笔付款上限留空表示不限。">
        <Field label="每日结算时间（UTC）" mode="time" value={form.settleTimeUtc} onChange={(v) => update("settleTimeUtc", v)} />
        <Field label="单笔最低付款" value={form.minPay} onChange={(v) => update("minPay", v)} suffix="U" />
        <Field label="单笔付款上限" value={form.maxPay} onChange={(v) => update("maxPay", v)} suffix="U" hint="留空为不限" />
        <Field label="最低提现金额" value={form.withdrawMin} onChange={(v) => update("withdrawMin", v)} suffix="U" />
      </Section>

      <Section title="档位与数量" hint="标准档入场比例按下方数量档位取；数量档位为空时使用标准档基础比例。">
        <Field label="标准档基础入场比例" value={form.stdEntryPct} onChange={(v) => update("stdEntryPct", v)} suffix="%" />
        <Field label="标准档单笔最大数量" mode="int" value={form.stdMaxQty} onChange={(v) => update("stdMaxQty", v)} suffix="个" />
        <Field label="体验档入场比例" value={form.expEntryPct} onChange={(v) => update("expEntryPct", v)} suffix="%" />
        <Field label="体验档单笔最大数量" mode="int" value={form.expMaxQty} onChange={(v) => update("expMaxQty", v)} suffix="个" />
        <Field label="单客户体验档上限" mode="int" value={form.expPerUser} onChange={(v) => update("expPerUser", v)} suffix="个" hint="0 表示不限" />
      </Section>

      <Section title="标准档数量档位" hint="闭区间，按顺序取第一个命中的档位；超出末档上限沿用末档比例。">
        {form.qtyTiers.length === 0 && (
          <p className="text-[12px]" style={{ color: "var(--ec-muted)" }}>未设置数量档位，全部使用标准档基础比例。</p>
        )}
        {form.qtyTiers.map((row, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className="ec-input flex h-9 flex-1 items-center px-2">
              <input aria-label={`档位${i + 1}下限`} inputMode="numeric" value={row.min} onChange={(e) => { if (isIntDraft(e.target.value)) updateTier(i, { min: e.target.value }); }} className="ec-num h-full w-full bg-transparent text-center text-[13px] outline-none" style={{ color: "var(--ec-text)" }} />
            </div>
            <span className="text-[12px]" style={{ color: "var(--ec-muted)" }}>至</span>
            <div className="ec-input flex h-9 flex-1 items-center px-2">
              <input aria-label={`档位${i + 1}上限`} inputMode="numeric" value={row.max} onChange={(e) => { if (isIntDraft(e.target.value)) updateTier(i, { max: e.target.value }); }} className="ec-num h-full w-full bg-transparent text-center text-[13px] outline-none" style={{ color: "var(--ec-text)" }} />
            </div>
            <div className="ec-input flex h-9 flex-1 items-center px-2">
              <input aria-label={`档位${i + 1}入场比例`} inputMode="decimal" value={row.entryPct} onChange={(e) => { if (isAmountDraft(e.target.value)) updateTier(i, { entryPct: e.target.value }); }} className="ec-num h-full w-full bg-transparent text-center text-[13px] outline-none" style={{ color: "var(--ec-text)" }} />
              <span className="text-[11px]" style={{ color: "var(--ec-muted)" }}>%</span>
            </div>
            <button type="button" aria-label="删除档位" onClick={() => setForm(prev => prev ? { ...prev, qtyTiers: prev.qtyTiers.filter((_, idx) => idx !== i) } : prev)} className="px-1 text-[12px]" style={{ color: "var(--ec-danger)" }}>删除</button>
          </div>
        ))}
        <button
          type="button"
          onClick={() => setForm(prev => prev ? { ...prev, qtyTiers: [...prev.qtyTiers, { min: "", max: "", entryPct: "" }] } : prev)}
          className="ec-btn-ghost h-9 w-full text-[13px]"
        >
          添加档位
        </button>
      </Section>

      <Section title="安全线" hint="对拼期内结算价跌到安全线 S = P0 − M ÷ q 及以下时，自动按结算价卖出并终止认领。单向期与卖出后不再触发。">
        <div className="flex items-center justify-between">
          <span className="text-[13px]">启用安全线自动终止</span>
          <Toggle checked={form.safetyEnabled} onChange={(v) => update("safetyEnabled", v)} label="启用安全线" />
        </div>
      </Section>

      <Section title="行情源" hint="至少 3 家可用行情源取中位数；单源价格偏离中位数超过阈值时暂停认领与结算。">
        <div className="grid grid-cols-2 gap-2">
          {(Object.keys(ETH_CLAIM_PRICE_SOURCE_LABEL) as EthClaimPriceSourceId[]).map((id) => {
            const active = form.sources.includes(id);
            return (
              <button key={id} type="button" onClick={() => toggleSource(id)} className={`flex h-9 items-center justify-center rounded-lg text-[13px] ${active ? "ec-chip-active" : "ec-chip"}`}>
                {ETH_CLAIM_PRICE_SOURCE_LABEL[id]}
              </button>
            );
          })}
        </div>
        <Field label="最少可用行情源" mode="int" value={form.minSources} onChange={(v) => update("minSources", v)} suffix="家" />
        <Field label="单源偏差暂停阈值" value={form.pauseDeviationPct} onChange={(v) => update("pauseDeviationPct", v)} suffix="%" />
        <div className="space-y-1.5 rounded-xl p-3" style={{ backgroundColor: "var(--ec-surface-2)" }}>
          {data.price.sources.map(s => (
            <div key={s.id} className="flex items-center justify-between text-[12px]">
              <span className="flex items-center gap-1.5">
                {s.ok ? <CheckCircle2 className="h-3.5 w-3.5" style={{ color: "var(--ec-success)" }} /> : <XCircle className="h-3.5 w-3.5" style={{ color: "var(--ec-danger)" }} />}
                {s.label}
              </span>
              <span className="ec-num" style={{ color: "var(--ec-muted)" }}>{s.ok ? `${fmtAmount(Number(s.price))} U` : s.error ?? "不可用"}</span>
            </div>
          ))}
          <div className="ec-divider border-t pt-1.5 text-[12px] ec-num" style={{ color: "var(--ec-muted)" }}>
            中位数 {data.price.price ? `${fmtAmount(Number(data.price.price))} U` : "--"} · 可用 {data.price.usableCount} 家
          </div>
        </div>
      </Section>

      <Section title="风控（仅后台）" hint="客户侧不展示。开启 KYC 后要求用户账户已填写实名信息。">
        <Field label="1:1 真实 ETH 仓位比例" value={form.realHedgeRatio} onChange={(v) => update("realHedgeRatio", v)} />
        <Field label="风险准备金比例下限" value={form.reservePctMin} onChange={(v) => update("reservePctMin", v)} suffix="%" />
        <Field label="风险准备金比例上限" value={form.reservePctMax} onChange={(v) => update("reservePctMax", v)} suffix="%" />
        <Field label="平台认领总量上限" mode="int" value={form.platformMaxClaims} onChange={(v) => update("platformMaxClaims", v)} suffix="个" hint="标准档未关闭认领合计，0 表示不限" />
        <Field label="单客户标准档上限" mode="int" value={form.singleStandardMaxQty} onChange={(v) => update("singleStandardMaxQty", v)} suffix="个" hint="0 表示不限" />
        <div className="flex items-center justify-between">
          <span className="text-[13px]">每日链上对账</span>
          <Toggle checked={form.dailyReconcile} onChange={(v) => update("dailyReconcile", v)} label="每日链上对账" />
        </div>
        <div className="flex items-center justify-between">
          <span className="text-[13px]">认领前需完成 KYC</span>
          <Toggle checked={form.kycRequired} onChange={(v) => update("kycRequired", v)} label="认领前需完成 KYC" />
        </div>
      </Section>

      <div className="grid grid-cols-2 gap-3">
        <button type="button" onClick={() => setForm(toForm(data.config))} disabled={saveMut.isPending} className="ec-btn-ghost h-12 text-[15px]">重置</button>
        <button type="button" onClick={handleSave} disabled={saveMut.isPending} className="ec-btn-primary h-12 text-[15px]">
          {saveMut.isPending ? "保存中" : "保存参数"}
        </button>
      </div>

      <Section title="风控统计">
        <div className="grid grid-cols-3 gap-2 text-center">
          <div>
            <div className="ec-num text-lg font-bold">{openCount}</div>
            <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>未关闭认领</div>
          </div>
          <div>
            <div className="ec-num text-lg font-bold">{openQty}</div>
            <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>未关闭总量（个）</div>
          </div>
          <div>
            <div className="ec-num text-lg font-bold">{fmtAmount(openBalance)}</div>
            <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>客户资金 M（U）</div>
          </div>
          <div>
            <div className="ec-num text-lg font-bold">{data.stats.todayNewClaims}</div>
            <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>今日新增（UTC）</div>
          </div>
          <div>
            <div className="ec-num text-lg font-bold">{data.stats.totalUsers}</div>
            <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>参与用户</div>
          </div>
          <div>
            <div className="ec-num text-lg font-bold">{fmtPctRatio(Number(data.config.risk.reservePctMin), 0)}–{fmtPctRatio(Number(data.config.risk.reservePctMax), 0)}</div>
            <div className="text-[11px]" style={{ color: "var(--ec-muted)" }}>准备金区间</div>
          </div>
        </div>
      </Section>

      <Section title="结算记录">
        <button
          type="button"
          onClick={() => settleMut.mutate({ force: true })}
          disabled={settleMut.isPending}
          className="ec-btn-ghost flex h-10 w-full items-center justify-center gap-1.5 text-[13px]"
        >
          <RefreshCw className={`h-4 w-4 ${settleMut.isPending ? "animate-spin" : ""}`} />
          {settleMut.isPending ? "结算中" : "立即结算今日"}
        </button>
        {data.settlementRuns.length === 0 ? (
          <p className="text-[12px]" style={{ color: "var(--ec-muted)" }}>暂无结算记录</p>
        ) : (
          <div className="text-[12px]">
            {data.settlementRuns.map((r, idx) => (
              <div key={r.settleDate} className={`flex items-start justify-between gap-3 py-2 ${idx > 0 ? "ec-divider border-t" : ""}`}>
                <div className="min-w-0">
                  <div className="ec-num font-semibold">{r.settleDate.slice(5)}</div>
                  <div className="mt-0.5 text-[11px]" style={{ color: "var(--ec-muted)" }}>
                    结算价 {r.price == null ? "--" : `${fmtAmount(r.price)} U`} · 处理 {r.processed} 个{r.failed ? ` · 失败 ${r.failed}` : ""}
                  </div>
                </div>
                <span className="shrink-0 whitespace-nowrap pt-0.5" style={{ color: r.status === "done" ? "var(--ec-success)" : r.status === "paused" || r.status === "partial" ? "var(--ec-warn)" : "var(--ec-muted)" }}>
                  {SETTLE_REASON[r.status] ?? r.status}
                </span>
              </div>
            ))}
            {data.settlementRuns[0]?.reason && (
              <p className="mt-1 text-[11px]" style={{ color: "var(--ec-muted)" }}>最近说明：{data.settlementRuns[0].reason}</p>
            )}
          </div>
        )}
        <p className="text-[11px]" style={{ color: "var(--ec-muted)" }}>最近尝试：{fmtDateTime(data.settlementRuns[0]?.lastAttemptAt)}</p>
      </Section>
    </div>
  );
}
