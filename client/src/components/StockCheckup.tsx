import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronRight, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { AI_STOCK_THEME as THEME } from "@/lib/ai-stock-theme";
import { StockSectionImageDownload } from "@/components/StockSectionImageDownload";
import type {
  StockCheckupDataStatus, StockCheckupEvidence, StockCheckupJob,
  StockCheckupReport, StockCheckupSection, StockCheckupSectionId,
} from "@shared/stock-checkup";

const SECTION_ORDER: { id: StockCheckupSectionId; title: string }[] = [
  { id: "trend", title: "趋势与量价" },
  { id: "valuation", title: "估值位置" },
  { id: "financial", title: "财务质量" },
  { id: "events", title: "公告与新闻" },
  { id: "risk", title: "风险检查" },
];
const DATA_LABELS: Record<StockCheckupDataStatus, string> = {
  ready: "可分析", partial: "部分资料", missing: "资料不足",
  stale: "数据过期", unavailable: "暂不可用",
};
const JOB_LABELS: Record<StockCheckupJob["status"], string> = {
  queued: "排队中", reading: "读取数据", calculating: "计算指标",
  analysing: "整理分析", completed: "体检完成", failed: "体检失败",
};
const isTerminal = (status: StockCheckupJob["status"]) => status === "completed" || status === "failed";
type Snapshot = { savedAt: string; report: StockCheckupReport };

/** Only external HTTPS links without embedded credentials are clickable. */
export function stockCheckupSafeSourceUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

export function stockCheckupDate(value: string | null): string {
  if (!value) return "—";
  return /^\d{8}$/.test(value)
    ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}`
    : value;
}

export function stockCheckupBeijingTime(value: string): string {
  if (/^\d{8}$/.test(value) || /^\d{4}-\d{2}-\d{2}$/.test(value)) return stockCheckupDate(value);
  // Unzoned timestamps from this Chinese-market UI are interpreted as Beijing time,
  // never as the viewing device's local timezone. ISO timestamps retain their offset.
  const normalized = value.trim().replace(" ", "T");
  const zoned = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(normalized)
    ? `${normalized}+08:00` : normalized;
  const date = new Date(zoned);
  if (!Number.isFinite(date.getTime())) return `${value || "—"}（时间待核验）`;
  const parts = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")}`;
}

export function stockCheckupStorageKey(userId: number | string, tsCode: string): string {
  return `ai-stock-checkup:v1:user:${encodeURIComponent(String(userId))}:stock:${encodeURIComponent(tsCode)}`;
}

// Validate the entire shared contract before rendering browser-stored JSON. A damaged
// or older local record must not make the stock detail page fail to render.
function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function isStringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(item => typeof item === "string");
}
const isNullableString = (value: unknown): value is string | null => value === null || typeof value === "string";
function isSectionId(value: unknown): value is StockCheckupSectionId {
  return SECTION_ORDER.some(section => section.id === value);
}
function isEvidence(value: unknown): value is StockCheckupEvidence {
  return isObject(value) && typeof value.id === "string" && isSectionId(value.section)
    && typeof value.label === "string" && typeof value.value === "string"
    && (value.numericValue === null || (typeof value.numericValue === "number" && Number.isFinite(value.numericValue)))
    && isNullableString(value.unit) && isNullableString(value.date) && isNullableString(value.period)
    && typeof value.source === "string" && typeof value.sourceUrl === "string" && typeof value.detail === "string"
    && ["neutral", "attention", "risk", "pending"].includes(String(value.severity));
}
function isSection(value: unknown): value is StockCheckupSection {
  return isObject(value) && isSectionId(value.id) && typeof value.title === "string"
    && ["ready", "partial", "missing", "stale", "unavailable"].includes(String(value.status))
    && typeof value.summary === "string" && Array.isArray(value.evidence)
    && value.evidence.every(item => isEvidence(item) && item.section === value.id);
}
export function isStockCheckupReport(value: unknown): value is StockCheckupReport {
  return isObject(value) && typeof value.id === "string" && typeof value.tsCode === "string"
    && typeof value.name === "string" && isNullableString(value.industry)
    && typeof value.generatedAt === "string" && isNullableString(value.marketDate)
    && typeof value.informationAsOf === "string" && typeof value.methodVersion === "string"
    && typeof value.dataVersion === "string" && Array.isArray(value.sections) && value.sections.every(isSection)
    && isObject(value.summary) && isStringList(value.summary.attention)
    && isStringList(value.summary.risk) && isStringList(value.summary.pending)
    && isObject(value.analysis) && ["rules", "ai", "unavailable"].includes(String(value.analysis.state))
    && typeof value.analysis.message === "string" && isNullableString(value.analysis.model)
    && isStringList(value.warnings);
}

export function parseStockCheckupSnapshots(raw: string | null, tsCode: string): Snapshot[] {
  if (raw === null) return [];
  const decoded: unknown = JSON.parse(raw);
  if (!Array.isArray(decoded)) throw new Error("本机体检记录格式不正确");
  // Ignore invalid records, but never reinterpret a record as a different stock.
  return decoded.filter((value): value is Snapshot => isObject(value)
    && typeof value.savedAt === "string" && isStockCheckupReport(value.report)
    && value.report.tsCode === tsCode).slice(0, 10);
}

export function mergeStockCheckupSnapshot(history: Snapshot[], report: StockCheckupReport, savedAt: string): Snapshot[] {
  return [{ savedAt, report }, ...history.filter(item => item.report.id !== report.id)].slice(0, 10);
}

class CheckupBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <section className="mx-auto w-full max-w-[480px] p-4" style={{ background: THEME.card, color: THEME.text }}>
      <div className="text-sm font-semibold">个股体检</div>
      <p className="mt-2 text-xs leading-relaxed" style={{ color: THEME.muted }}>体检区暂不可用，股票资料及图表仍可查看。</p>
      <button type="button" onClick={() => this.setState({ failed: false })} className="mt-2 text-xs" style={{ color: THEME.accent }}>重新加载体检区</button>
    </section>;
  }
}

export function StockCheckup({ tsCode, canGenerate }: { tsCode: string; canGenerate?: boolean }) {
  const { user } = useAuth();
  // A keyed inner component resets report, job, mutation, and history immediately on
  // route/account changes. A late request from the old stock cannot hydrate the new one.
  const identity = `${tsCode}:${user?.id ?? "guest"}`;
  return <CheckupBoundary key={identity}>
    <StockCheckupBody key={identity} tsCode={tsCode} userId={user?.id ?? null}
      canGenerate={Boolean(user) && (canGenerate ?? true)} />
  </CheckupBoundary>;
}

function StockCheckupBody({ tsCode, userId, canGenerate: requestedCanGenerate }: {
  tsCode: string; userId: number | null; canGenerate: boolean;
}) {
  const accessQuery = trpc.ledger.getLedger37PresentationContext.useQuery(
    { ledgerId: 37, viewAsUserId: userId ?? undefined },
    { enabled: userId !== null, placeholderData: undefined, retry: false, staleTime: 0,
      refetchOnMount: "always", refetchOnWindowFocus: true, throwOnError: false },
  );
  // Fail closed until the server confirms this exact viewer after mount. The parent
  // boolean only narrows permission; it never substitutes for the real AI access gate.
  const canRead = Boolean(userId !== null && !accessQuery.error && accessQuery.isFetchedAfterMount
    && accessQuery.data?.viewerUserId === userId
    && (accessQuery.data.canManage || accessQuery.data.aiEnabled));
  const canGenerate = requestedCanGenerate && canRead;
  const [report, setReport] = useState<StockCheckupReport | null>(null);
  const [job, setJob] = useState<StockCheckupJob | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [openSections, setOpenSections] = useState<StockCheckupSectionId[]>([]);
  const [visible, setVisible] = useState(() => typeof document === "undefined" || document.visibilityState === "visible");
  const alive = useRef(true);
  const startLock = useRef(false);
  const storageKey = userId === null ? null : stockCheckupStorageKey(userId, tsCode);

  useEffect(() => {
    alive.current = true;
    const onVisibility = () => setVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      alive.current = false;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  useEffect(() => {
    if (!storageKey || !canRead) { setHistory([]); return; }
    try {
      setHistory(parseStockCheckupSnapshots(window.localStorage.getItem(storageKey), tsCode));
    } catch {
      setHistoryError("本机记录无法读取；报告生成和下载仍可使用。");
      toast.error("无法读取本机体检记录，请检查浏览器存储权限");
    }
  }, [storageKey, tsCode, canRead]);

  const latest = trpc.aiStockCheckupLatest.useQuery({ tsCode }, {
    enabled: Boolean(tsCode) && canRead, retry: false, refetchOnWindowFocus: false,
    staleTime: 0, refetchOnMount: "always", placeholderData: undefined,
    throwOnError: false, trpc: { abortOnUnmount: true },
  });
  // Reading a saved backend report is allowed on mount; this does not start a model.
  useEffect(() => {
    const candidate = latest.data;
    if (canRead && !latest.error && latest.isFetchedAfterMount && candidate?.tsCode === tsCode) {
      setReport(previous => previous ?? candidate);
    }
  }, [latest.data, latest.error, latest.isFetchedAfterMount, canRead, tsCode]);

  const startMutation = trpc.aiStockCheckupStart.useMutation({ retry: false });
  const active = Boolean(job && !isTerminal(job.status));
  const statusQuery = trpc.aiStockCheckupStatus.useQuery({ jobId: job?.jobId ?? "" }, {
    enabled: Boolean(job?.jobId) && active && visible && canRead,
    retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
    refetchIntervalInBackground: false, throwOnError: false,
    refetchInterval: (query: { state: { data: StockCheckupJob | undefined } }) =>
      canRead && visible && job && !isTerminal(query.state.data?.status ?? job.status) ? 1500 : false,
    trpc: { abortOnUnmount: true },
  });

  const applyJob = useCallback((incoming: StockCheckupJob) => {
    if (!alive.current) return;
    setJob(incoming);
    if (incoming.status === "completed") {
      if (!incoming.report || incoming.report.tsCode !== tsCode) {
        setReportError("任务已结束，但未取得本股票的有效报告，请重新体检。");
        return;
      }
      setReport(incoming.report);
      setSelectedHistoryId(null);
      setOpenSections([]);
      setReportError(null);
    }
  }, [tsCode]);

  useEffect(() => {
    const incoming = statusQuery.data;
    if (incoming && incoming.jobId === job?.jobId) applyJob(incoming);
  }, [statusQuery.data, job?.jobId, applyJob]);

  const generate = async () => {
    if (!canGenerate || !tsCode || startLock.current || active) return;
    startLock.current = true;
    setStartError(null);
    setReportError(null);
    setSelectedHistoryId(null);
    try {
      const incoming: StockCheckupJob = await startMutation.mutateAsync({
        tsCode, force: Boolean(report) || job?.status === "failed" || Boolean(reportError),
      });
      applyJob(incoming);
    } catch (error: unknown) {
      if (!alive.current) return;
      setStartError(error instanceof Error ? error.message : "未能发起体检，请稍后重试。");
    } finally {
      startLock.current = false;
    }
  };

  const selectedSnapshot = history.find(item => item.report.id === selectedHistoryId);
  const displayedReport = canRead ? selectedSnapshot?.report ?? report : null;
  const busy = startMutation.isPending || active;
  const failure = startError ?? reportError ?? (job?.status === "failed" ? job.error || job.message || "本次体检失败，请稍后重新体检。" : null);
  const hasSavedCurrent = Boolean(report && history.some(item => item.report.id === report.id));

  const saveCurrent = () => {
    if (!canRead || !report || !storageKey || selectedSnapshot) return;
    try {
      // Re-read before writing so another open tab's recent snapshots are retained.
      const stored = parseStockCheckupSnapshots(window.localStorage.getItem(storageKey), tsCode);
      const next = mergeStockCheckupSnapshot(stored, report, new Date().toISOString());
      window.localStorage.setItem(storageKey, JSON.stringify(next));
      setHistory(next);
      setHistoryError(null);
      toast.success("已保存到本机（仅此浏览器，最近10条）");
    } catch {
      setHistoryError("未能保存到本机，请检查存储权限或空间；可下载报告备份。");
      toast.error("本机保存失败，报告未保存，请检查浏览器存储权限或空间");
    }
  };

  const downloadReport = () => {
    if (!displayedReport) return;
    let url: string | null = null;
    let link: HTMLAnchorElement | null = null;
    try {
      const text = (value: string) => value.replace(/[\\`*_{}\[\]<>]/g, "\\$&").replace(/\r?\n/g, " ");
      const content = [
        `# ${text(displayedReport.name)} · 个股体检`,
        `股票：${displayedReport.tsCode}｜行情截至：${stockCheckupDate(displayedReport.marketDate)}`,
        `生成时间：${stockCheckupBeijingTime(displayedReport.generatedAt)}（北京时间）`,
        displayedReport.analysis.message,
        ...([['关注点', displayedReport.summary.attention], ['主要风险', displayedReport.summary.risk], ['待核验事项', displayedReport.summary.pending]] as const)
          .flatMap(([title, items]) => [`## ${title}`, ...items.map(item => `- ${text(item)}`)]),
        ...displayedReport.sections.flatMap(section => [
          `## ${section.title} · ${DATA_LABELS[section.status]}`, text(section.summary),
          ...section.evidence.flatMap(evidence => [
            `### ${text(evidence.label)}：${text(evidence.value)}${evidence.numericValue !== null && /^[+-]?[\d,.]+$/.test(evidence.value) ? text(evidence.unit || '') : ''}`,
            `日期：${text(stockCheckupDate(evidence.date))}｜报告期/区间：${text(stockCheckupDate(evidence.period))}`,
            text(evidence.detail),
            `来源：${text(evidence.source)}${stockCheckupSafeSourceUrl(evidence.sourceUrl) ? ` ${stockCheckupSafeSourceUrl(evidence.sourceUrl)}` : ''}`,
          ]),
        ]),
        '## 资料与口径提示', ...displayedReport.warnings.map(text),
        `资料截至：${stockCheckupBeijingTime(displayedReport.informationAsOf)}（北京时间）`,
        `方法版本：${displayedReport.methodVersion}｜数据版本：${displayedReport.dataVersion}｜报告编号：${displayedReport.id}`,
        '仅作公开资料研究，不构成投资建议。',
      ].join('\n\n') + '\n';
      const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
      url = URL.createObjectURL(blob);
      link = document.createElement("a");
      link.href = url;
      link.download = `个股体检-${displayedReport.tsCode}-${displayedReport.generatedAt}.md`.replace(/[\\/:*?"<>|]/g, "-");
      document.body.appendChild(link);
      link.click();
    } catch {
      toast.error("报告下载失败，请稍后重试");
    } finally {
      link?.remove();
      if (url) {
        const downloadUrl = url;
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
      }
    }
  };

  return <section data-stock-export-section className="mx-auto w-full max-w-[480px] px-4 py-4"
    style={{ background: THEME.card, color: THEME.text, overflowWrap: "anywhere" }} aria-label="个股体检">
    <div className="flex items-center justify-between gap-3">
      <h2 className="min-w-0 text-sm font-semibold">个股体检</h2>
      <button type="button" data-stock-export-hide disabled={!canGenerate || !tsCode || busy}
        onClick={() => void generate()} className="flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-semibold disabled:opacity-50"
        style={{ background: THEME.accent, color: "#fff" }}>
        {busy ? "体检进行中" : report || job ? "重新体检" : "一键体检"}
      </button>
    </div>
    <div className="mt-2 space-y-0.5 text-[11px] leading-relaxed" style={{ color: THEME.muted }}>
      <p>行情截至：{displayedReport ? stockCheckupDate(displayedReport.marketDate) : "待体检读取"}</p>
      <p>生成时间：{displayedReport ? `${stockCheckupBeijingTime(displayedReport.generatedAt)}（北京时间）` : "尚未生成"}</p>
    </div>
    {!canGenerate && <div data-stock-export-hide className="mt-2 text-xs leading-relaxed" style={{ color: THEME.muted }}>
      <p>{userId === null ? "登录后可发起体检。" : accessQuery.error ? "体检权限暂未确认，请重试。"
        : !accessQuery.isFetchedAfterMount ? "正在确认体检权限…" : "当前账号未获体检功能权限。"}</p>
      {userId !== null && accessQuery.error && <button type="button" onClick={() => void accessQuery.refetch()} className="mt-1" style={{ color: THEME.accent }}>重试确认权限</button>}
    </div>}
    {!busy && canGenerate && <p data-stock-export-hide className="mt-1.5 text-[10px] leading-relaxed" style={{ color: THEME.muted }}>点击才会发起分析并产生调用费用，打开页面不会自动生成。</p>}

    {busy && <div role="status" aria-live="polite" className="mt-3 rounded-lg px-3 py-2.5" style={{ background: THEME.accentSoft }}>
      <div className="text-xs font-semibold" style={{ color: THEME.accent }}>
        {startMutation.isPending ? "正在发起体检" : job ? JOB_LABELS[job.status] : "等待任务"}
      </div>
      {job?.message && !startMutation.isPending && <p className="mt-1 text-xs leading-relaxed">{job.message}</p>}
      {report && <p className="mt-1 text-[11px] leading-relaxed" style={{ color: THEME.muted }}>正在重新体检，下方仍为上次报告；完成后更新。</p>}
      {!visible && <p className="mt-1 text-[11px]" style={{ color: THEME.muted }}>页面在后台，状态查询已暂停；回到前台后继续。</p>}
      {statusQuery.error && <p className="mt-1 text-[11px] leading-relaxed" style={{ color: THEME.muted }}>暂未取得最新任务状态，前台每1.5秒重试查询，不会重新发起分析。</p>}
    </div>}
    {failure && <div role="alert" className="mt-3 rounded-lg border px-3 py-2.5" style={{ borderColor: THEME.border, background: THEME.riseBackground }}>
      <p className="text-xs leading-relaxed" style={{ color: THEME.rise }}>{failure}</p>
      {report && <p className="mt-1 text-[11px]" style={{ color: THEME.muted }}>本次未更新，下方保留上次报告。</p>}
    </div>}
    {latest.error && !report && !busy && <div data-stock-export-hide className="mt-2 flex items-start justify-between gap-2 text-[11px] leading-relaxed" style={{ color: THEME.muted }}>
      <span>最近报告暂未读取，{userId === null ? "请先登录。" : "可重试读取或主动发起体检。"}</span>
      {userId !== null && <button type="button" onClick={() => void latest.refetch()} className="shrink-0" style={{ color: THEME.accent }}>重试读取</button>}
    </div>}

    {!displayedReport ? <div className="mt-3 rounded-lg p-3" style={{ background: THEME.surface }}>
      <div className="text-xs leading-relaxed">
        <p className="font-medium">{canRead && latest.isLoading && !busy ? "正在读取最近报告…" : "尚无可展示的体检报告"}</p>
        <p className="mt-1" style={{ color: THEME.muted }}>以真实行情及可取得的公开资料核对关注点，每条证据标明日期、口径与来源。</p>
      </div>
    </div> : <>
      {selectedSnapshot && <div className="mt-3 rounded-lg px-3 py-2 text-[11px] leading-relaxed" style={{ background: THEME.surface }}>
        <p className="font-medium">正在查看本机历史快照，非最新报告</p>
        <p style={{ color: THEME.muted }}>保存于 {stockCheckupBeijingTime(selectedSnapshot.savedAt)}（北京时间）</p>
        <button type="button" data-stock-export-hide onClick={() => { setSelectedHistoryId(null); setOpenSections([]); }} className="mt-1 font-medium" style={{ color: THEME.accent }}>返回当前体检</button>
      </div>}
      <div className="mt-3 flex items-center gap-1.5 text-xs font-semibold" style={{ color: displayedReport.analysis.state === "ai" ? THEME.accent : THEME.muted }}>
        {displayedReport.analysis.state === "ai" ? "AI已整理关注点" : "数据摘要 · AI解读暂不可用"}
      </div>
      {displayedReport.analysis.message && <p className="mt-1 text-[11px] leading-relaxed" style={{ color: THEME.muted }}>{displayedReport.analysis.message}</p>}
      <div className="mt-3 space-y-2">
        <StockCheckupSummaryGroup title="关注点" items={displayedReport.summary.attention} kind="attention" />
        <StockCheckupSummaryGroup title="主要风险" items={displayedReport.summary.risk} kind="risk" />
        <StockCheckupSummaryGroup title="待核验事项" items={displayedReport.summary.pending} kind="pending" />
      </div>
      <p className="mb-1 mt-3 text-[10px]" style={{ color: THEME.muted }}>以下状态表示资料可用性，不是股票评级；点击查看证据。</p>
      <div>
        {SECTION_ORDER.map(({ id, title }) => <StockCheckupEvidenceSection key={id} title={title} id={id}
          section={displayedReport.sections.find(section => section.id === id)} open={openSections.includes(id)}
          onToggle={() => setOpenSections(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id])} />)}
      </div>
      {displayedReport.warnings.length > 0 && <div className="mt-3 rounded-lg px-3 py-2" style={{ background: THEME.surface }}>
        <p className="text-[11px] font-semibold">资料与口径提示</p>
        <ul className="mt-1 list-none space-y-1 pl-0 text-[11px] leading-relaxed" style={{ color: THEME.muted }}>
          {displayedReport.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
        </ul>
      </div>}
      <div className="mt-3 space-y-1 text-[10px] leading-relaxed" style={{ color: THEME.muted }}>
        <p>资料截至：{stockCheckupBeijingTime(displayedReport.informationAsOf)}（北京时间）</p>
        <p>方法 {displayedReport.methodVersion} · 数据 {displayedReport.dataVersion}</p>
        <p>分析方式：{displayedReport.analysis.state === "ai" ? "AI整理" : displayedReport.analysis.state === "rules" ? "规则数据摘要" : "AI解读不可用"}{displayedReport.analysis.model ? ` · 模型 ${displayedReport.analysis.model}` : ""}</p>
      </div>
      <div data-stock-export-hide className="mt-3 flex flex-wrap items-center gap-2 border-t pt-3" style={{ borderColor: THEME.border }}>
        <button type="button" onClick={saveCurrent} disabled={!storageKey || Boolean(selectedSnapshot) || busy}
          className="flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium disabled:opacity-50" style={{ color: THEME.accent, borderColor: THEME.border }}>
          {hasSavedCurrent && !selectedSnapshot ? "已保存到本机" : "保存本次体检"}
        </button>
        <button type="button" onClick={downloadReport} className="flex min-h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium" style={{ color: THEME.text, borderColor: THEME.border }}>
          下载报告
        </button>
        <div className="ml-auto"><StockSectionImageDownload title="个股体检（当前展开内容）" textOnly /></div>
      </div>
      <p data-stock-export-hide className="mt-1.5 text-[10px] leading-relaxed" style={{ color: THEME.muted }}>下载为中文Markdown报告，含完整证据。保存仅在此浏览器，按账号与股票隔离保留最近10条；清除缓存后不可恢复。</p>
    </>}

    {historyError && <p data-stock-export-hide role="status" className="mt-2 text-[11px] leading-relaxed" style={{ color: THEME.rise }}>{historyError}</p>}
    {history.length > 0 && <div data-stock-export-hide className="mt-3 border-t pt-2" style={{ borderColor: THEME.border }}>
      <button type="button" onClick={() => setHistoryOpen(value => !value)} aria-expanded={historyOpen}
        className="flex min-h-8 w-full items-center gap-1.5 text-xs" style={{ color: THEME.muted }}>
        本机历史记录（{history.length}/10）
        <ChevronDown size={14} className={`ml-auto transition-transform ${historyOpen ? "rotate-180" : ""}`} />
      </button>
      {historyOpen && <div className="mt-1 space-y-1">
        {history.map(snapshot => <button type="button" key={snapshot.report.id}
          onClick={() => { setSelectedHistoryId(snapshot.report.id); setOpenSections([]); }}
          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-[11px] leading-relaxed"
          style={{ background: selectedHistoryId === snapshot.report.id ? THEME.accentSoft : THEME.surface, color: THEME.text }}>
          <span className="min-w-0">{stockCheckupBeijingTime(snapshot.report.generatedAt)}<br /><span style={{ color: THEME.muted }}>行情 {stockCheckupDate(snapshot.report.marketDate)} · 本机快照</span></span><ChevronRight size={14} className="shrink-0" />
        </button>)}
        <p className="pt-1 text-[10px]" style={{ color: THEME.muted }}>时间为北京时间。查看历史不覆盖当前报告。</p>
      </div>}
    </div>}
    <p className="mt-3 text-[10px] leading-relaxed" style={{ color: THEME.muted }}>仅作公开资料研究，不构成投资建议；资料缺失或未发现异常均不代表无风险。</p>
  </section>;
}

export function StockCheckupSummaryGroup({ title, items, kind }: { title: string; items: string[]; kind: "attention" | "risk" | "pending" }) {
  const color = kind === "risk" ? THEME.rise : kind === "attention" ? THEME.accent : THEME.muted;
  const empty = kind === "risk" ? "本次摘要未列出风险，不代表不存在风险。"
    : kind === "pending" ? "本次摘要未列出待核验事项，请留意资料状态。" : "本次摘要未列出关注点，可展开模块查看资料。";
  return <div className="rounded-lg border px-3 py-2.5" style={{ borderColor: THEME.border, borderLeft: `3px solid ${color}` }}>
    <h3 className="text-xs font-semibold" style={{ color }}>{title}</h3>
    {items.length ? <ul className="mt-1.5 list-none space-y-1 pl-0 text-[13px] leading-relaxed">
      {items.map((item, index) => <li key={index}>{item}</li>)}
    </ul> : <p className="mt-1 text-xs leading-relaxed" style={{ color: THEME.muted }}>{empty}</p>}
  </div>;
}

export function StockCheckupEvidenceSection({ id, title, section, open, onToggle }: {
  id: StockCheckupSectionId; title: string; section?: StockCheckupSection; open: boolean; onToggle: () => void;
}) {
  const status = section?.status ?? "missing";
  const summary = section?.summary || "本次报告未提供该模块摘要。";
  const contentId = `stock-checkup-section-${id}`;
  return <div className="border-b" style={{ borderColor: THEME.border }}>
    <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={contentId} className="w-full py-3 text-left">
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 text-xs font-semibold">{title}</h3>
        <span className="shrink-0 rounded px-1.5 py-0.5 text-[10px]" style={{
          background: status === "ready" ? THEME.accentSoft : THEME.surface,
          color: status === "ready" ? THEME.accent : THEME.muted,
        }}>{DATA_LABELS[status]}</span>
        <ChevronDown size={14} className={`shrink-0 transition-transform ${open ? "rotate-180" : ""}`} style={{ color: THEME.muted }} />
      </div>
      <p className={`mt-1.5 text-xs leading-relaxed ${open ? "" : "line-clamp-2"}`} style={{ color: THEME.muted }}>{summary}</p>
    </button>
    {open && <div id={contentId} className="space-y-2 pb-3">
      {section?.evidence.length ? section.evidence.map(evidence => <EvidenceCard key={evidence.id} evidence={evidence} />)
        : <p className="rounded-md px-3 py-2 text-xs" style={{ background: THEME.surface, color: THEME.muted }}>本模块暂无可展示的证据，不能据此判断安全或无事件。</p>}
    </div>}
  </div>;
}

function EvidenceCard({ evidence }: { evidence: StockCheckupEvidence }) {
  const sourceUrl = stockCheckupSafeSourceUrl(evidence.sourceUrl);
  return <article className="rounded-lg border px-3 py-2.5" style={{ borderColor: THEME.border, background: THEME.background }}>
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
      <h4 className="font-medium">{evidence.label}</h4>
      <p className="font-semibold" style={{ color: evidence.severity === "risk" ? THEME.rise : THEME.text }}>{evidence.value}{evidence.numericValue !== null && /^[+-]?[\d,.]+$/.test(evidence.value) ? evidence.unit : ''}</p>
    </div>
    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] leading-relaxed" style={{ color: THEME.muted }}>
      <span>日期：{evidence.date && /[T ]\d{2}:\d{2}/.test(evidence.date) ? `${stockCheckupBeijingTime(evidence.date)}（北京时）` : stockCheckupDate(evidence.date)}</span>
      <span>报告期 / 区间：{stockCheckupDate(evidence.period)}</span>
    </div>
    <p className="mt-1.5 whitespace-pre-wrap text-[11px] leading-relaxed">{evidence.detail || "暂无补充说明。"}</p>
    <div className="mt-1.5 text-[10px] leading-relaxed" style={{ color: THEME.muted }}>
      来源：{sourceUrl ? <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline underline-offset-2" style={{ color: THEME.accent }}>{evidence.source || "查看原始来源"}<ExternalLink size={10} /></a>
        : <span>{evidence.source || "未标注"} · 无可用HTTPS链接</span>}
    </div>
  </article>;
}

export default StockCheckup;
