import { useState } from "react";
import { useLocation, useSearch } from "wouter";
import { ArrowLeft, ArrowDownCircle, ArrowUpCircle, Loader2 } from "lucide-react";
import { trpc } from "../lib/trpc";
import { restoreLedgerViewAsState } from "../lib/authIdentity";
import { getInternalTransferPresentation } from "../lib/walletTransferPresentation";
import { walletPageThemeForSearch } from "../lib/walletPageTheme";
import { AI_WALLET_SETTLEMENT_ASSETS } from "@shared/ai-wallet-assets";
import { isWalletFlowCurrency } from "@shared/wallet-flow-currency";

// 从交易备注中提取世界杯球队 code（小写），如 [ES] → 'es'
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

function cleanWalletFlowNote(value: unknown) {
  return String(value || "")
    .replace(/^\[CNY\]\s*/i, "")
    .replace(/\[站内转账\]\s*/g, "")
    .trim();
}

function hasOrderContext(note: string) {
  return /(订单|谷底|征筹|增筹|净收益|卖出|成交|结算|委托|融资)/.test(note);
}

function getUsdtFlowLabel(item: { sourceType?: string; type?: string; amount?: string | number; note?: string; description?: string }) {
  const amount = Number(item.amount ?? 0);
  const isPositive = amount >= 0;
  const rawNote = String(item.note || item.description || "");
  const note = cleanWalletFlowNote(rawNote);
  if (rawNote.includes('[站内转账]')) return isPositive ? '站内转账收款' : '站内转账汇款';
  if (item.sourceType === 'recharge') return '充值到账';
  if (item.sourceType === 'opening') return '历史期初余额';
  if (item.sourceType === 'wallet_hold' && item.type === 'manual_freeze') return '手动冻结';
  if (item.sourceType === 'wallet_hold' && item.type === 'manual_release') return '手动解冻';
  if (item.sourceType === 'manual') return isPositive ? (hasOrderContext(note) ? '订单入账' : '入账') : (hasOrderContext(note) ? '订单扣除' : '扣除');
  if (item.sourceType === 'balance_history') {
    if (hasOrderContext(note)) return isPositive ? '订单入账' : '订单扣除';
    const labels: Record<string, string> = { consume: '消费', refund: '退款', reward: '入账', withdraw: '提现', reward_clawback: '入账回退' };
    return labels[String(item.type || '')] || '资金流水';
  }
  return isPositive ? '入账' : '扣除';
}

export default function WalletTransactions() {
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
    ? `?from=miban&account=${params.get("account") === "CNY" ? "CNY" : "CRYPTO"}`
    : isWangka
    ? `?from=wangka&account=${params.get("account") === "CNY" ? "CNY" : "CRYPTO"}`
    : isAmway
    ? `?from=amway&account=${params.get("account") === "CNY" ? "CNY" : "CRYPTO"}`
    : isBeauty
    ? `?from=beauty&account=${params.get("account") === "CNY" ? "CNY" : "CRYPTO"}`
    : viewAsUserId
    ? `?fromLedger=${sourceLedgerId}&account=CRYPTO&viewAs=${viewAsUserId}`
    : `?fromLedger=${sourceLedgerId}&account=CRYPTO`;
  const walletQueryForAccount = (account: "USDT" | "CNY" | "CRYPTO") => {
    const walletAccount = account === "USDT" ? "CRYPTO" : account;
    if (isMiban) return `?from=miban&account=${walletAccount}`;
    if (isWangka) return `?from=wangka&account=${walletAccount}`;
    if (isAmway) return `?from=amway&account=${walletAccount}`;
    if (isBeauty) return `?from=beauty&account=${walletAccount}`;
    return viewAsUserId
      ? `?fromLedger=${sourceLedgerId}&account=${walletAccount}&viewAs=${viewAsUserId}`
      : `?fromLedger=${sourceLedgerId}&account=${walletAccount}`;
  };
  const backTo = isYaban
    ? "/yaban/wallet"
    : isWangka
    ? `/p/proj_cg22u3/wallet${walletQuery}`
    : isAmway
    ? `/p/proj_6nbd4c/wallet${walletQuery}`
    : isBeauty
    ? `/beauty/wallet${walletQuery}`
    : `${isMiban ? "/p/proj_hzxm2t/wallet" : "/wallet"}${walletQuery}`;
  const walletBase = isBeauty ? "/beauty/wallet" : isAmway ? "/p/proj_6nbd4c/wallet" : "/wallet";
  const switchAsset = (asset: string) => {
    if (asset === "USDT") return;
    if (asset === "CNY") return setLocation(`${walletBase}/cny-transactions${walletQueryForAccount("CNY")}`);
    if (isMiban) return setLocation(`/wallet/asset-transactions?asset=${encodeURIComponent(asset)}&from=miban&account=CRYPTO`);
    if (isWangka) return setLocation(`/wallet/asset-transactions?asset=${encodeURIComponent(asset)}&from=wangka&account=CRYPTO`);
    if (isAmway) return setLocation(`/p/proj_6nbd4c/wallet/asset-transactions?asset=${encodeURIComponent(asset)}&from=amway&account=CRYPTO`);
    if (isBeauty) return setLocation(`/beauty/wallet/asset-transactions?asset=${encodeURIComponent(asset)}&from=beauty&account=CRYPTO`);
    setLocation(`/wallet/asset-transactions?asset=${encodeURIComponent(asset)}&fromLedger=${sourceLedgerId}&account=CRYPTO${viewAsUserId ? `&viewAs=${viewAsUserId}` : ""}`);
  };

  type FilterType = "all" | "recharge" | "withdraw" | "manual";
  const [activeType, setActiveType] = useState<FilterType>("all");

  // 统一走 afGetMyRechargeHistory（全局口径，不传 ledgerId）
  const historyQuery = trpc.ledger.afGetMyRechargeHistory.useQuery(
    { ...(viewAsUserId ? { viewAsUserId } : {}) },
    { staleTime: 30000, retry: 1 }
  );

  const formatDate = (dateStr: string | Date) => {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) return '时间未知';
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    const day = date.getDate().toString().padStart(2, '0');
    const hours = date.getHours().toString().padStart(2, '0');
    const minutes = date.getMinutes().toString().padStart(2, '0');
    return `${year}-${month}-${day} ${hours}:${minutes}`;
  };

  const allItems: any[] = ((historyQuery.data as any[]) || [])
    .filter((item: any) => isWalletFlowCurrency(item, "USDT"));

  const filteredItems = allItems.filter((item: any) => {
    if (activeType === "all") return true;
    if (activeType === "recharge") return item.sourceType === 'recharge';
    if (activeType === "withdraw") return item.sourceType === 'balance_history' && item.type === 'withdraw';
    if (activeType === "manual") return item.sourceType === 'manual';
    return true;
  });

  const isLoading = historyQuery.isLoading;
  const hasLoadError = historyQuery.isError;

  // ============ 牙伴蓝白主题 ============
  if (isYaban) {
    return (
      <div className="min-h-screen pb-20" style={{ background: '#F4F8FB' }}>
        <div className="sticky top-0 z-10" style={{ background: 'linear-gradient(135deg,#2196C8,#3BA9E0)' }}>
          <div className="flex items-center px-4 py-3">
            <button onClick={() => setLocation(backTo)} className="mr-3 flex items-center justify-center w-9 h-9 rounded-full" style={{ background: 'rgba(255,255,255,0.18)' }}>
              <ArrowLeft className="w-5 h-5 text-white" />
            </button>
            <h1 className="text-lg font-semibold text-white">交易明细</h1>
            <select value="USDT" onChange={(event) => switchAsset(event.target.value)} className="ml-auto max-w-[118px] rounded-lg border border-white/30 bg-white/10 px-2 py-1 text-xs font-semibold text-white outline-none" aria-label="切换明细币种">
              <option value="USDT">USDT</option><option value="CNY">CNY</option>{AI_WALLET_SETTLEMENT_ASSETS.map((asset) => <option key={asset} value={asset}>{asset}</option>)}
            </select>
          </div>
        </div>
        <div className="sticky top-[56px] z-10 bg-white shadow-sm">
          <div className="flex px-4">
            {(['all', 'recharge', 'withdraw', 'manual'] as FilterType[]).map(type => {
              const labels: Record<FilterType, string> = { all: '全部', recharge: '充值', withdraw: '提现', manual: '调账' };
              return (
                <button
                  key={type}
                  onClick={() => setActiveType(type)}
                  className="flex-1 py-3 text-center font-medium transition-colors text-sm"
                  style={activeType === type
                    ? { color: '#1E88D6', borderBottom: '2px solid #1E88D6' }
                    : { color: '#8AA0B2', borderBottom: '2px solid transparent' }
                  }
                >
                  {labels[type]}
                </button>
              );
            })}
          </div>
        </div>
        <div className="p-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-20">
              <Loader2 className="w-8 h-8 animate-spin text-[#1E88D6]" />
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="text-center py-20 text-gray-400">暂无交易记录</div>
          ) : (
            <div className="space-y-3">
              {filteredItems.map((item: any) => {
                const amt = parseFloat(String(item.amount));
                const isPositive = amt >= 0;
                const noteText = item.note || item.description || '';
                const wcCode = extractWcTeamCode(noteText);
                const transfer = getInternalTransferPresentation(noteText, isPositive ? "in" : "out");
                const label = transfer?.primary || getUsdtFlowLabel(item);
                const detail = transfer?.secondary || noteText;
                return (
                  <div key={item.id} className="rounded-2xl p-4 bg-white" style={{ boxShadow: '0 4px 16px rgba(33,150,200,0.1)' }}>
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex items-center">
                        <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center mr-2 flex-shrink-0" style={{ background: isPositive ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.08)' }}>
                          {wcCode ? (
                            <img src={`/flags/${wcCode}.png`} alt={wcCode} className="w-8 h-8 object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                          ) : (
                            isPositive ? <ArrowDownCircle className="w-5 h-5 text-green-500" /> : <ArrowUpCircle className="w-5 h-5 text-red-500" />
                          )}
                        </div>
                        <div>
                          {!wcCode && (
                            <div className="font-medium text-gray-800 text-sm">{label}</div>
                          )}
                          <div className="text-xs text-gray-400 mt-0.5">{formatDate(item.createdAt)} <span className="text-gray-300">UTC+8</span></div>
                        </div>
                      </div>
                      <div className="text-right">
                        <div className={`text-lg font-bold ${isPositive ? 'text-green-600' : 'text-red-500'}`}>
                          {isPositive ? '+' : ''}{amt.toFixed(4)} USDT
                        </div>
                      </div>
                    </div>
                    {!wcCode && detail && (
                      <div className="text-xs text-gray-500 mt-1 ml-10">{detail}</div>
                    )}
                    {item.balanceAfter != null && (
                      <div className="text-xs mt-2 pt-2 border-t border-gray-100 flex justify-between items-center">
                        <span className="text-gray-400">余额</span>
                        <span className="text-gray-600 font-medium">{parseFloat(String(item.balanceAfter)).toFixed(2)} USDT</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ============ 全局钱包主题（旺咔为粉米白，其他保持黑金） ============
  return (
    <div className="min-h-screen pb-20" data-amway-wallet-page={isAmway ? "true" : undefined} data-beauty-wallet-page={isBeauty ? "true" : undefined} style={{ background: theme.bgGradient }}>
      {/* 顶部导航 */}
      <div className="sticky top-0 z-10 border-b" style={{ background: theme.headerBg, borderColor: theme.divider }}>
        <div style={{ height: '2px', background: theme.topLine }} />
        <div className="flex items-center px-4 py-3">
          <button onClick={() => setLocation(backTo)} className="mr-3">
            <ArrowLeft className="w-6 h-6" style={{ color: theme.accentLight }} />
          </button>
          <h1 className="flex items-center gap-1.5 text-lg font-semibold tracking-widest" style={{ color: theme.accentLight }}>
            {isAmway ? <img src="https://haoyouji-images-1396946788.cos.ap-shanghai.myqcloud.com/miban-amway/amway-official-logo.png" alt="链上安利" className="h-5 w-5 rounded-full" /> : null}
            交易明细
          </h1>
          <select value="USDT" onChange={(event) => switchAsset(event.target.value)} className="ml-auto max-w-[118px] rounded-lg border px-2 py-1 text-xs font-semibold outline-none" style={{ background: theme.card, borderColor: theme.border, color: theme.accentLight }} aria-label="切换明细币种">
            <option value="USDT">USDT</option><option value="CNY">CNY</option>{AI_WALLET_SETTLEMENT_ASSETS.map((asset) => <option key={asset} value={asset}>{asset}</option>)}
          </select>
        </div>
      </div>

      {/* 类型筛选 */}
      <div className="sticky top-[57px] z-10 border-b" style={{ background: theme.headerBg, borderColor: theme.divider }}>
        <div className="flex px-4">
          {(['all', 'recharge', 'withdraw', 'manual'] as FilterType[]).map(type => {
            const labels: Record<FilterType, string> = { all: '全部', recharge: '充值', withdraw: '提现', manual: '调账' };
            return (
              <button
                key={type}
                onClick={() => setActiveType(type)}
                className="flex-1 py-3 text-center font-medium transition-colors text-sm"
                style={activeType === type
                  ? { color: theme.accent, borderBottom: `2px solid ${theme.accent}` }
                  : { color: theme.textMuted, borderBottom: '2px solid transparent' }
                }
              >
                {labels[type]}
              </button>
            );
          })}
        </div>
      </div>

      {/* 交易列表 */}
      <div className="p-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin" style={{ color: theme.accent }} />
          </div>
        ) : hasLoadError ? (
          <div className="px-5 py-16 text-center">
            <p className="text-sm font-medium" style={{ color: theme.text }}>USDT 流水暂时无法读取</p>
            <p className="mt-1 text-xs" style={{ color: theme.textMuted }}>请稍后重新加载；余额与流水不会因此被更改。</p>
            <button type="button" onClick={() => void historyQuery.refetch()} className="mt-4 rounded-full px-4 py-2 text-xs font-semibold" style={{ background: theme.accent, color: theme.buttonText }}>重新加载</button>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="text-center py-20" style={{ color: theme.textMuted }}>暂无交易记录</div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item: any) => {
              const amt = parseFloat(String(item.amount));
              const isPositive = amt >= 0;
              const noteText = item.note || item.description || '';
              const wcCode = extractWcTeamCode(noteText);
              const transfer = getInternalTransferPresentation(noteText, isPositive ? "in" : "out");
              const label = transfer?.primary || getUsdtFlowLabel(item);
              const detail = transfer?.secondary || noteText;
              return (
                <div
                  key={item.id}
                  className="rounded-2xl p-4"
                  style={{ background: theme.cardGradient, border: `1px solid ${theme.border}`, boxShadow: theme.shadow }}
                >
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-center">
                      <div className="w-8 h-8 rounded-full overflow-hidden flex items-center justify-center mr-2 flex-shrink-0"
                        style={{ background: isPositive ? 'rgba(46,158,107,0.12)' : 'rgba(214,69,69,0.10)' }}
                      >
                        {wcCode ? (
                          <img
                            src={`/flags/${wcCode}.png`}
                            alt={wcCode}
                            className="w-8 h-8 object-cover"
                            onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                          />
                        ) : (
                          isPositive
                            ? <ArrowDownCircle className="w-5 h-5" style={{ color: theme.income }} />
                            : <ArrowUpCircle className="w-5 h-5" style={{ color: theme.expense }} />
                        )}
                      </div>
                      <div>
                        {!wcCode && (
                          <div className="font-medium text-sm" style={{ color: theme.text }}>{label}</div>
                        )}
                        <div className="text-xs mt-0.5" style={{ color: theme.textMuted }}>{formatDate(item.createdAt)} <span style={{ color: theme.textMuted }}>UTC+8</span></div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-bold" style={{ color: isPositive ? theme.income : theme.expense }}>
                        {isPositive ? '+' : ''}{amt.toFixed(4)} USDT
                      </div>
                    </div>
                  </div>

                  {/* 非世界杯才显示备注文字 */}
                  {!wcCode && detail && (
                    <div className="text-xs mt-1 ml-10" style={{ color: theme.textMuted }}>{detail}</div>
                  )}

                  {/* 余额快照 */}
                  {item.balanceAfter != null && (
                    <div className="text-xs mt-2 pt-2 border-t flex justify-between items-center" style={{ borderColor: theme.divider }}>
                      <span style={{ color: theme.textMuted }}>余额</span>
                      <span className="font-medium" style={{ color: theme.textMuted }}>{parseFloat(String(item.balanceAfter)).toFixed(2)} USDT</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
