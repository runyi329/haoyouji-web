import { useEffect, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { ArrowLeft, ArrowDownCircle, ArrowUpCircle, RefreshCw } from "lucide-react";
import { trpc } from "../lib/trpc";
import { restoreLedgerViewAsState } from "../lib/authIdentity";
import { getCryptoAssetIconSrc } from "../lib/cryptoAssetIcons";
import { getInternalTransferPresentation } from "../lib/walletTransferPresentation";
import { DEFAULT_WALLET_PAGE_THEME, walletPageThemeForSearch, type WalletPageTheme } from "../lib/walletPageTheme";
import { AI_WALLET_SETTLEMENT_ASSETS } from "@shared/ai-wallet-assets";

function formatTime(dateStr: string) {
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "时间未知";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// 从交易备注中提取世界杯球队 code（大写），如 [ES] → 'es'
function extractWcTeamCode(note: string): string | null {
  const isWcRelated = note.includes('世界杯投注') || note.includes('订单作废-退回投注');
  if (!isWcRelated) return null;
  const codeMatch = note.match(/\[([A-Z]{2,10})\]/);
  if (codeMatch) return codeMatch[1].toLowerCase();
  const nameToCode: Record<string, string> = {
    '西班牙': 'es', '法国': 'fr', '英格兰': 'gb-eng', '巴西': 'br', '阿根廷': 'ar',
    '葡萄牙': 'pt', '德国': 'de', '荷兰': 'nl', '挪威': 'no', '比利时': 'be',
    '哥伦比亚': 'co', '摩洛哥': 'ma', '日本': 'jp', '美国': 'us', '瑞士': 'ch',
    '乌拉圭': 'uy', '墨西哥': 'mx', '厄瓜多尔': 'ec', '克罗地亚': 'hr', '土耳其': 'tr',
    '塞内加尔': 'sn', '瑞典': 'se', '奥地利': 'at', '苏格兰': 'gb-sct', '加拿大': 'ca',
    '科特迪瓦': 'ci', '巴拉圭': 'py', '捷克': 'cz', '埃及': 'eg', '波黑': 'ba',
    '韩国': 'kr', '阿尔及利亚': 'dz', '加纳': 'gh', '澳大利亚': 'au', '突尼斯': 'tn',
    '伊朗': 'ir', '刚果民主共和国': 'cd', '南非': 'za', '沙特阿拉伯': 'sa', '巴拿马': 'pa',
    '卡塔尔': 'qa', '佛得角': 'cv', '新西兰': 'nz', '伊拉克': 'iq', '乌兹别克斯坦': 'uz',
    '库拉索': 'cw', '约旦': 'jo', '海地': 'ht',
  };
  for (const [name, code] of Object.entries(nameToCode)) {
    if (note.includes(name)) return code;
  }
  return null;
}

function cleanNote(value: unknown) {
  return String(value || "")
    .replace(/^\[CNY\]\s*/i, "")
    .replace(/\[站内转账\]\s*/g, "")
    .trim();
}

function summarizeNote(value: unknown) {
  const note = cleanNote(value).replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  if (!note) return "";
  if (/历史.*手工/.test(note) && /担保/.test(note) && /应收账款/.test(note)) {
    return /解冻|释放/.test(note) ? "历史手工担保 · 应收账款解冻" : "历史手工担保 · 应收账款冻结";
  }
  if (/应收账款/.test(note) && /冻结|占用/.test(note)) return "应收账款冻结";
  if (/应收账款/.test(note) && /解冻|释放/.test(note)) return "应收账款解冻";
  return note.length > 40 ? `${note.slice(0, 40).replace(/[，、；\s]+$/, "")}…` : note;
}

function getCnyFlowPresentation(noteValue: unknown, isIn: boolean, sourceType?: string) {
  const rawNote = cleanNote(noteValue);
  const detail = summarizeNote(noteValue);
  const transfer = getInternalTransferPresentation(String(noteValue || ""), isIn ? "in" : "out");
  if (sourceType === "manual_hold") return { primary: isIn ? "手动解冻" : "手动冻结", secondary: detail, status: isIn ? "已恢复可用" : "已冻结" };
  if (transfer) return { primary: transfer.primary, secondary: transfer.secondary || detail, status: isIn ? "已入账" : "已扣除" };
  if (/担保.*(冻结|占用)|冻结/.test(rawNote)) return { primary: "担保冻结", secondary: detail, status: "担保" };
  if (/解冻|释放/.test(rawNote)) return { primary: "担保解冻", secondary: detail, status: "已恢复" };
  if (/提现/.test(rawNote)) return { primary: "提现", secondary: detail, status: "已扣除" };
  if (/充值/.test(rawNote)) return { primary: "充值到账", secondary: detail, status: "已入账" };
  if (/退款/.test(rawNote)) return { primary: "退款", secondary: detail, status: "已入账" };
  if (/(订单|谷底|征筹|增筹|净收益|卖出|成交|结算|委托|融资)/.test(rawNote)) return { primary: isIn ? "订单入账" : "订单扣除", secondary: detail, status: isIn ? "已入账" : "已扣除" };
  if (/手工|手动|调账/.test(rawNote)) return { primary: isIn ? "入账" : "扣除", secondary: detail, status: isIn ? "已入账" : "已扣除" };
  return { primary: isIn ? "入账" : "扣除", secondary: detail, status: isIn ? "已入账" : "已扣除" };
}

type CnyHistoryPagination = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasPrevious: boolean;
  hasNext: boolean;
};

function HistoryPagination({ data, pageSize, isFetching, isError, isYaban, theme = DEFAULT_WALLET_PAGE_THEME, onPageChange, onPageSizeChange }: {
  data?: CnyHistoryPagination;
  pageSize: number;
  isFetching: boolean;
  isError: boolean;
  isYaban: boolean;
  theme?: WalletPageTheme;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}) {
  const textColor = isYaban ? "#5A7A92" : theme.textMuted;
  const controlStyle = {
    background: isYaban ? "#fff" : theme.card,
    color: isYaban ? "#0E5A9E" : theme.accentLight,
    border: isYaban ? "1px solid #D3E7F5" : `1px solid ${theme.border}`,
  };
  return (
    <nav aria-label="人民币流水分页" aria-busy={isFetching} className="space-y-2.5 rounded-xl p-3" style={{ background: isYaban ? "#E8F3FA" : theme.card, color: textColor }}>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span>{isError ? "总笔数暂不可用" : data ? `共${data.total.toLocaleString("zh-CN")}笔记录` : "总笔数加载中…"}</span>
        <label className="flex shrink-0 items-center gap-1.5">
          每页
          <select aria-label="每页流水笔数" value={pageSize} disabled={isFetching} onChange={(event) => onPageSizeChange(Number(event.target.value))} className="h-8 rounded-lg px-2 outline-none disabled:opacity-40" style={controlStyle}>
            {[20, 50, 100].map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
          笔
        </label>
      </div>
      <div className="flex items-center justify-between gap-2">
        <button type="button" disabled={isFetching || isError || !data?.hasPrevious} onClick={() => { if (!isFetching && !isError && data?.hasPrevious) onPageChange(Math.max(1, data.page - 1)); }} className="h-9 shrink-0 rounded-lg px-3 text-xs disabled:cursor-not-allowed disabled:opacity-40" style={controlStyle}>上一页</button>
        <span aria-live="polite" className="min-w-0 text-center text-[11px]">
          {isError ? "读取失败" : data ? `第 ${data.totalPages === 0 ? 0 : data.page} 页 / 共 ${data.totalPages} 页` : "页码加载中…"}
        </span>
        <button type="button" disabled={isFetching || isError || !data?.hasNext} onClick={() => { if (!isFetching && !isError && data?.hasNext) onPageChange(data.page + 1); }} className="h-9 shrink-0 rounded-lg px-3 text-xs disabled:cursor-not-allowed disabled:opacity-40" style={controlStyle}>下一页</button>
      </div>
    </nav>
  );
}

function TransactionNote({ note, isYaban, theme = DEFAULT_WALLET_PAGE_THEME }: { note: string; isYaban: boolean; theme?: WalletPageTheme }) {
  if (!note.trim()) return null;
  return (
    <details className="mt-2 text-[11px]" style={{ color: isYaban ? "#5A7A92" : theme.textMuted }}>
      <summary className="w-fit cursor-pointer select-none rounded py-1 focus-visible:outline focus-visible:outline-2" style={{ color: isYaban ? "#1E88D6" : theme.accent }}>查看备注</summary>
      <div className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap break-words rounded-lg p-2.5 leading-5 [overflow-wrap:anywhere]" style={{ background: isYaban ? "#F4F8FB" : theme.subtle }}>
        {note}
      </div>
    </details>
  );
}

export default function WalletCnyTransactions() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const params = new URLSearchParams(search);
  const isYaban = params.get("from") === "yaban";
  const isMiban = params.get("from") === "miban";
  const isWangka = params.get("from") === "wangka";
  const isAmway = params.get("from") === "amway";
  const isBeauty = params.get("from") === "beauty";
  const theme = walletPageThemeForSearch(search);
  const viewAsUserId = isMiban || isWangka || isAmway || isBeauty ? undefined : restoreLedgerViewAsState(params.get("viewAs"));
  const sourceLedgerId = isMiban || isWangka || isAmway || isBeauty ? undefined : params.get("fromLedger") === "37" ? "37" : "52";
  const walletQuery = isMiban
    ? `?from=miban&account=${params.get("account") === "CRYPTO" ? "CRYPTO" : "CNY"}`
    : isWangka
    ? `?from=wangka&account=${params.get("account") === "CRYPTO" ? "CRYPTO" : "CNY"}`
    : isAmway
    ? `?from=amway&account=${params.get("account") === "CRYPTO" ? "CRYPTO" : "CNY"}`
    : viewAsUserId
    ? `?fromLedger=${sourceLedgerId}&account=CNY&viewAs=${viewAsUserId}`
    : `?fromLedger=${sourceLedgerId}&account=CNY`;
  const backTo = isWangka
    ? `/p/proj_cg22u3/wallet${walletQuery}`
    : isAmway
    ? `/p/proj_6nbd4c/wallet${walletQuery}`
    : isBeauty
    ? `/beauty/wallet${walletQuery}`
    : `${isMiban ? "/p/proj_hzxm2t/wallet" : "/wallet"}${walletQuery}`;
  const walletQueryForAccount = (account: "USDT" | "CNY" | "CRYPTO") => {
    if (isMiban) return `?from=miban&account=${account === "USDT" ? "CRYPTO" : account}`;
    if (isWangka) return `?from=wangka&account=${account === "USDT" ? "CRYPTO" : account}`;
    if (isAmway) return `?from=amway&account=${account === "USDT" ? "CRYPTO" : account}`;
    if (isBeauty) return `?from=beauty&account=${account === "USDT" ? "CRYPTO" : account}`;
    return viewAsUserId
      ? `?fromLedger=${sourceLedgerId}&account=${account}&viewAs=${viewAsUserId}`
      : `?fromLedger=${sourceLedgerId}&account=${account}`;
  };
  const walletBase = isBeauty ? "/beauty/wallet" : isAmway ? "/p/proj_6nbd4c/wallet" : "/wallet";
  const switchAsset = (asset: string) => {
    if (asset === "CNY") return;
    if (asset === "USDT") return setLocation(`${walletBase}/transactions${walletQueryForAccount("USDT")}`);
    if (isMiban) return setLocation(`/wallet/asset-transactions?asset=${encodeURIComponent(asset)}&from=miban&account=CRYPTO`);
    if (isWangka) return setLocation(`/wallet/asset-transactions?asset=${encodeURIComponent(asset)}&from=wangka&account=CRYPTO`);
    if (isAmway) return setLocation(`/p/proj_6nbd4c/wallet/asset-transactions?asset=${encodeURIComponent(asset)}&from=amway&account=CRYPTO`);
    if (isBeauty) return setLocation(`/beauty/wallet/asset-transactions?asset=${encodeURIComponent(asset)}&from=beauty&account=CRYPTO`);
    setLocation(`/wallet/asset-transactions?asset=${encodeURIComponent(asset)}&fromLedger=${sourceLedgerId}&account=CRYPTO${viewAsUserId ? `&viewAs=${viewAsUserId}` : ""}`);
  };
  const [historyParams, setHistoryParams] = useState<{ page: number; pageSize: 20 | 50 | 100; filter: "all" | "in" | "out" }>({ page: 1, pageSize: 50, filter: "all" });
  const { page, pageSize, filter } = historyParams;

  const cnyBalanceQuery = trpc.recharge.getCnyBalance.useQuery();
  const cnyBalanceSummaryQuery = trpc.recharge.getCnyBalanceSummary.useQuery();
  const cnyHistoryQuery = trpc.recharge.getCnyHistoryPage.useQuery({ page, pageSize, filter }, { retry: false });
  useEffect(() => {
    const correctedPage = cnyHistoryQuery.data?.page;
    if (!cnyHistoryQuery.isFetching && !cnyHistoryQuery.isError && correctedPage && correctedPage !== page) {
      setHistoryParams((previous) => previous.page === page ? { ...previous, page: correctedPage } : previous);
    }
  }, [cnyHistoryQuery.data?.page, cnyHistoryQuery.isFetching, cnyHistoryQuery.isError, page]);
  const changeFilter = (nextFilter: "all" | "in" | "out") => {
    if (cnyHistoryQuery.isFetching) return;
    setHistoryParams((previous) => ({ ...previous, filter: nextFilter, page: 1 }));
  };
  const changePageSize = (nextPageSize: number) => {
    if (cnyHistoryQuery.isFetching) return;
    const pageSize = nextPageSize === 20 || nextPageSize === 50 || nextPageSize === 100 ? nextPageSize : 50;
    setHistoryParams((previous) => ({ ...previous, pageSize, page: 1 }));
  };
  const changePage = (nextPage: number) => {
    if (cnyHistoryQuery.isFetching) return;
    setHistoryParams((previous) => ({ ...previous, page: nextPage }));
  };
  const isRefreshing = cnyBalanceQuery.isFetching || cnyBalanceSummaryQuery.isFetching || cnyHistoryQuery.isFetching;
  const refresh = () => {
    if (isRefreshing) return;
    void cnyBalanceQuery.refetch();
    void cnyBalanceSummaryQuery.refetch();
    void cnyHistoryQuery.refetch();
  };
  const pagination = <HistoryPagination data={cnyHistoryQuery.data} pageSize={pageSize} isFetching={cnyHistoryQuery.isFetching} isError={cnyHistoryQuery.isError} isYaban={isYaban} theme={theme} onPageChange={changePage} onPageSizeChange={changePageSize} />;
  const historyDisclaimer = <p className="px-1 text-center text-[10px] leading-4" style={{ color: isYaban ? "#5A7A92" : theme.textMuted }}>明细按日期分页；历史补录仅还原已含迁入资金，不重复计入余额。</p>;

  const cnyBalance = typeof cnyBalanceQuery.data === "number" ? cnyBalanceQuery.data : 0;
  const cnySummary = cnyBalanceSummaryQuery.data ?? { total: cnyBalance, frozen: 0, available: cnyBalance };

  // 明细排序、方向、总笔数和真实流水历史余额均以服务端返回结果为准。
  const transactions = (cnyHistoryQuery.data?.items ?? []).map((m: any) => {
    const originalNote = String(m.note ?? "");
    const rawNote = originalNote.replace(/^\[CNY\]/, "");
    const isIn = Number(m.amount) > 0;
    const historicalSource = m.source_type === "historical_principal_source";
    const presentation = historicalSource
      ? { primary: "微信存入", secondary: summarizeNote(m.note), status: "历史补录 · 已含迁入金额" }
      : getCnyFlowPresentation(m.note, isIn, m.source_type);
    const wcCode = extractWcTeamCode(rawNote);
    return {
      id: m.id,
      amount: Math.abs(Number(m.amount)),
      isIn,
      historicalSource,
      balanceAfter: historicalSource ? Number.NaN : Number(m.balance_after),
      availableAfter: historicalSource ? Number.NaN : Number(m.available_after),
      primaryLabel: presentation.primary,
      secondaryLabel: presentation.secondary,
      status: presentation.status,
      rawNote: originalNote,
      wcCode,
      createdAt: historicalSource ? String(m.business_date ?? "日期待核实") : m.created_at,
    };
  });

  // ============ 牙伴蓝白主题 ============
  if (isYaban) {
    return (
      <div className="min-h-screen" style={{ background: "#F4F8FB" }}>
        {/* 顶部导航 */}
        <div
          className="sticky top-0 z-20 flex items-center justify-between px-4 py-3"
          style={{ background: "linear-gradient(135deg,#2196C8,#3BA9E0)" }}
        >
          <button
            onClick={() => setLocation("/yaban/wallet")}
            className="flex items-center justify-center w-9 h-9 rounded-full"
            style={{ background: "rgba(255,255,255,0.18)" }}
          >
            <ArrowLeft className="w-5 h-5 text-white" />
          </button>
          <span className="text-base font-bold text-white">人民币明细</span>
          <select value="CNY" onChange={(event) => switchAsset(event.target.value)} className="ml-auto max-w-[104px] rounded-lg border border-white/30 bg-white/10 px-2 py-1 text-xs font-semibold text-white outline-none" aria-label="切换明细币种">
            <option value="USDT">USDT</option><option value="CNY">CNY</option>{AI_WALLET_SETTLEMENT_ASSETS.map((asset) => <option key={asset} value={asset}>{asset}</option>)}
          </select>
          <button
            onClick={refresh}
            disabled={isRefreshing}
            aria-label="刷新人民币流水"
            className="flex items-center justify-center w-9 h-9 rounded-full disabled:opacity-40"
            style={{ background: "rgba(255,255,255,0.18)" }}
          >
            <RefreshCw className="w-4 h-4 text-white" />
          </button>
        </div>

        <div className="px-4 pb-24 pt-4 space-y-4">
          {/* 余额 + 统计卡片 */}
          <div
            className="rounded-2xl p-5"
            style={{ background: "#fff", boxShadow: "0 4px 16px rgba(33,150,200,0.12)" }}
          >
            <div className="mb-4">
              <div className="text-xs mb-1 text-gray-400">当前余额</div>
              <div className="flex items-baseline space-x-2">
                <span className="text-4xl font-bold tabular-nums text-[#0E5A9E]">
                  {cnyBalance.toFixed(2)}
                </span>
                <span className="text-base font-medium text-[#1E88D6]">CNY</span>
              </div>
              <div className="mt-2 flex gap-3 text-xs">
                <span className="text-gray-400">可用 <b className="font-semibold text-[#0E5A9E]">{Number(cnySummary.available).toFixed(2)}</b></span>
                {Number(cnySummary.frozen) > 0 && <span className="text-gray-400">冻结 <b className="font-semibold text-[#5A7A92]">{Number(cnySummary.frozen).toFixed(2)}</b></span>}
              </div>
            </div>
          </div>

          {/* 筛选 Tab */}
          <div className="flex rounded-xl p-1" style={{ background: "#E8F3FA" }}>
            {(["all", "in", "out"] as const).map((f) => (
              <button
                key={f}
                onClick={() => changeFilter(f)}
                disabled={cnyHistoryQuery.isFetching}
                className="flex-1 py-2 rounded-lg text-xs font-semibold transition-all disabled:opacity-40"
                style={
                  filter === f
                    ? { background: "#1E88D6", color: "#fff" }
                    : { color: "#5A7A92", background: "transparent" }
                }
              >
                {f === "all" ? "全部" : f === "in" ? "收入" : "支出"}
              </button>
            ))}
          </div>

          {/* 流水列表 */}
          <div className="rounded-2xl overflow-hidden" style={{ background: "#fff", boxShadow: "0 4px 16px rgba(33,150,200,0.1)" }}>
            {cnyHistoryQuery.isError ? (
              <div role="alert" className="px-5 py-12 text-center text-xs text-[#5A7A92]">
                <p>流水读取失败，请重试</p>
                <button type="button" disabled={cnyHistoryQuery.isFetching} onClick={() => { if (!cnyHistoryQuery.isFetching) void cnyHistoryQuery.refetch(); }} className="mt-3 rounded-lg bg-[#E8F3FA] px-4 py-2 font-semibold text-[#1E88D6] disabled:opacity-40">{cnyHistoryQuery.isFetching ? "重试中…" : "重试"}</button>
              </div>
            ) : cnyHistoryQuery.isLoading || cnyHistoryQuery.isFetching ? (
              <div role="status" className="py-12 text-center text-xs text-gray-400">加载中...</div>
            ) : transactions.length === 0 ? (
              <div className="py-12 text-center text-xs text-gray-400">
                暂无{filter === "in" ? "收入" : filter === "out" ? "支出" : ""}记录
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {transactions.map((tx) => (
                  <div key={tx.id} className="px-5 py-4">
                    <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center space-x-3">
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden"
                        style={{ background: tx.isIn ? "rgba(34,197,94,0.1)" : "rgba(239,68,68,0.08)" }}
                      >
                        {tx.wcCode ? (
                          <img
                            src={`/flags/${tx.wcCode}.png`}
                            alt={tx.wcCode}
                            className="w-9 h-9 object-cover rounded-full"
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                            }}
                          />
                        ) : (
                          tx.isIn
                            ? <ArrowDownCircle className="w-4 h-4 text-green-500" />
                            : <ArrowUpCircle className="w-4 h-4 text-red-500" />
                        )}
                      </div>
                      <div className="min-w-0">
                        {!tx.wcCode && (
                          <div className="text-sm font-medium text-gray-700">
                            {tx.primaryLabel}
                          </div>
                        )}
                        <div className="text-xs mt-0.5 text-gray-400">{tx.historicalSource ? tx.createdAt.slice(0, 10) : formatTime(tx.createdAt)}</div>
                        {tx.secondaryLabel && <div className="mt-1 truncate text-xs text-gray-400">{tx.secondaryLabel}</div>}
                        {tx.historicalSource && <div className="mt-1 text-[10px] text-[#5A7A92]">{tx.status}</div>}
                      </div>
                    </div>
                    <div className="shrink-0 whitespace-nowrap text-base font-bold tabular-nums" style={{ color: tx.isIn ? "#16a34a" : "#ef4444" }}>
                      {tx.isIn ? "+" : "-"}{tx.amount.toFixed(2)}
                      <span className="text-xs font-normal ml-1 text-gray-400">CNY</span>
                    </div>
                    </div>
                    <TransactionNote note={tx.rawNote} isYaban />
                  </div>
                ))}
              </div>
            )}
          </div>
          {pagination}
          {historyDisclaimer}
        </div>
      </div>
    );
  }

  // ============ 全局钱包主题（旺咔为粉米白，其他保持黑金） ============
  return (
    <div className="min-h-screen" data-amway-wallet-page={isAmway ? "true" : undefined} data-beauty-wallet-page={isBeauty ? "true" : undefined} style={{ background: theme.bg }}>
      <div
        className="sticky top-0 z-20 flex items-center justify-between px-4 py-3"
        style={{ background: theme.headerBg, borderBottom: `1px solid ${theme.border}`, backdropFilter: "blur(10px)" }}
      >
        <button
          onClick={() => setLocation(backTo)}
          className="flex items-center justify-center w-9 h-9 rounded-full"
          style={{ background: theme.subtle, border: `1px solid ${theme.border}` }}
        >
          <ArrowLeft className="w-5 h-5" style={{ color: theme.accentLight }} />
        </button>
        <div className="min-w-0 flex-1 text-center">
          <p className="flex items-center justify-center gap-1.5 text-base font-semibold tracking-wide" style={{ color: theme.accentLight }}>
            {isAmway ? <img src="https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-amway/amway-official-logo.png" alt="链上安利" className="h-4 w-4 rounded-full" /> : null}
            资金明细
          </p>
          <p className="mt-0.5 text-[10px]" style={{ color: theme.textMuted }}>人民币账户 · 资金明细</p>
        </div>
        <button
          onClick={refresh}
          disabled={isRefreshing}
          aria-label="刷新人民币流水"
          className="flex items-center justify-center w-9 h-9 rounded-full disabled:opacity-40"
          style={{ background: theme.subtle, border: `1px solid ${theme.border}` }}
        >
          <RefreshCw className="w-4 h-4" style={{ color: theme.accent }} />
        </button>
      </div>

      <main className="space-y-3 px-4 pb-12 pt-4">
        <section className="rounded-2xl p-3.5" style={{ background: theme.card, border: `1px solid ${theme.border}`, boxShadow: theme.shadow }}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold" style={{ color: theme.text }}>筛选明细</p>
              <p className="mt-0.5 text-[10px]" style={{ color: theme.textMuted }}>查看全部、收入或支出记录</p>
            </div>
            <span className="shrink-0 rounded-full px-2 py-1 text-[10px]" style={{ background: theme.accentSoft, color: theme.accentLight }}>{cnyHistoryQuery.isError ? "读取失败" : cnyHistoryQuery.data ? `共${cnyHistoryQuery.data.total.toLocaleString("zh-CN")}笔记录` : "加载中…"}</span>
          </div>
          <div className="mt-3 flex gap-1.5 overflow-x-auto pb-1">
            {(["all", "in", "out"] as const).map((f) => {
              const selected = filter === f;
              return <button key={f} type="button" onClick={() => changeFilter(f)} disabled={cnyHistoryQuery.isFetching} className="h-7 shrink-0 rounded-full px-3 text-[11px] font-semibold disabled:opacity-40" style={{ background: selected ? theme.primaryGradient : theme.subtle, color: selected ? theme.buttonText : theme.textMuted, border: selected ? "1px solid transparent" : `1px solid ${theme.border}` }}>{f === "all" ? "全部类型" : f === "in" ? "收入" : "支出"}</button>;
            })}
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl" style={{ background: theme.card, border: `1px solid ${theme.border}`, boxShadow: theme.shadow }}>
          {cnyHistoryQuery.isError ? (
            <div role="alert" className="px-5 py-16 text-center" style={{ color: theme.text }}>
              <p className="text-sm font-medium">流水读取失败，请重试</p>
              <button type="button" disabled={cnyHistoryQuery.isFetching} onClick={() => { if (!cnyHistoryQuery.isFetching) void cnyHistoryQuery.refetch(); }} className="mt-3 rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-40" style={{ background: theme.accentSoft, color: theme.accentLight }}>{cnyHistoryQuery.isFetching ? "重试中…" : "重试"}</button>
            </div>
          ) : cnyHistoryQuery.isLoading || cnyHistoryQuery.isFetching ? (
            <div role="status" className="py-20 text-center text-xs" style={{ color: theme.textMuted }}>加载中...</div>
          ) : transactions.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <p className="text-sm font-medium" style={{ color: theme.text }}>此筛选条件下暂无资金明细</p>
              <p className="mt-1 text-xs" style={{ color: theme.textMuted }}>可调整筛选条件后再查看</p>
            </div>
          ) : (
            <div>
              {transactions.map((tx, index) => {
                const iconSrc = tx.wcCode ? `/flags/${tx.wcCode}.png` : getCryptoAssetIconSrc("CNY");
                return <div key={tx.id} className="px-4 py-3.5" style={{ borderBottom: index < transactions.length - 1 ? `1px solid ${theme.divider}` : "none" }}>
                  <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="relative mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full" style={{ background: theme.subtle, border: `1px solid ${theme.border}` }}>
                      {iconSrc ? <img src={iconSrc} alt={tx.wcCode ? tx.wcCode : "人民币图标"} className="h-full w-full object-cover" /> : <span className="text-xs font-bold" style={{ color: theme.accentLight }}>¥</span>}
                      <span className="absolute bottom-0.5 right-0.5 h-2 w-2 rounded-full border-2" style={{ background: tx.isIn ? theme.income : theme.expense, borderColor: theme.card }} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium" style={{ color: theme.text }}>{tx.primaryLabel} <span className="font-normal" style={{ color: theme.textMuted }}>· CNY</span></p>
                      <p className="mt-0.5 text-[11px]" style={{ color: theme.textMuted }}>{tx.historicalSource ? tx.createdAt.slice(0, 10) : formatTime(tx.createdAt)}</p>
                      {tx.secondaryLabel && <p className="mt-1 max-w-52 truncate text-[10px]" style={{ color: theme.textMuted }}>{tx.secondaryLabel}</p>}
                      <p className="mt-1 text-[10px]" style={{ color: theme.textMuted }}>{tx.status}</p>
                    </div>
                  </div>
                  <div className="w-[108px] shrink-0 text-right">
                    <p className="whitespace-nowrap text-sm font-bold tabular-nums" style={{ color: tx.isIn ? theme.income : theme.expense }}>{tx.isIn ? "+" : "-"}¥{tx.amount.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                    {Number.isFinite(tx.balanceAfter) && <p className="mt-0.5 text-[10px] tabular-nums" style={{ color: theme.textMuted }}>余额 ¥{tx.balanceAfter.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
                    {Number.isFinite(tx.availableAfter) && <p className="mt-0.5 text-[10px] tabular-nums" style={{ color: theme.textMuted }}>可用 ¥{tx.availableAfter.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>}
                  </div>
                  </div>
                  <TransactionNote note={tx.rawNote} isYaban={false} theme={theme} />
                </div>;
              })}
            </div>
          )}
        </section>
        {pagination}

        {historyDisclaimer}
      </main>
    </div>
  );
}
