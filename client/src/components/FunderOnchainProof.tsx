import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { trpc } from '@/lib/trpc';
import { getCryptoAssetIconSrc } from '@/lib/cryptoAssetIcons';
import {
  FUNDER_ONCHAIN_PROOF_NETWORKS,
  FUNDER_ONCHAIN_PROOF_SYMBOLS,
  FUNDER_ONCHAIN_PROOF_TOKENS,
  normalizeFunderOnchainProofAddress,
  sumFunderOnchainProofEthBalances,
  type FunderOnchainProofDraft,
  type FunderOnchainProofSymbol,
  type FunderOnchainProofResult,
} from '@shared/funder-onchain-proof';

function formatBalance(value: string) {
  if (!/^\d+(\.\d+)?$/.test(value)) return '暂未获取';
  const [integer, fraction] = value.split('.');
  if (!fraction) return integer;
  return `${integer}.${fraction.slice(0, 8).replace(/0+$/, '')}`.replace(/\.$/, '');
}
function TokenIcon({ symbol }: { symbol: FunderOnchainProofSymbol }) {
  const src = getCryptoAssetIconSrc(symbol === 'WBTC' ? 'BTC' : symbol);
  return src ? (
    <img src={src} alt={symbol} className="h-6 w-6 shrink-0 rounded-full" loading="lazy" />
  ) : (
    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-sky-200 bg-sky-50 text-[9px] font-bold text-sky-700">{symbol.slice(0, 2)}</span>
  );
}
function useProofReads(ledgerId: number, address: string, mainTokens: readonly FunderOnchainProofSymbol[]) {
  const ethereum = trpc.ledger.funderReadOnchainBalances.useQuery(
    { ledgerId, address, tokens: [...mainTokens], chainId: 1 },
    { enabled: Boolean(normalizeFunderOnchainProofAddress(address)), refetchInterval: 60_000, refetchOnWindowFocus: true, retry: false, staleTime: 30_000 },
  );
  // BSC 固定读取同一个地址上的 ETH(BEP-20)，不提供网络或 BSC 币种选择。
  const bsc = trpc.ledger.funderReadOnchainBalances.useQuery(
    { ledgerId, address, tokens: ['ETH'], chainId: 56 },
    { enabled: Boolean(normalizeFunderOnchainProofAddress(address)), refetchInterval: 60_000, refetchOnWindowFocus: true, retry: false, staleTime: 30_000 },
  );
  const results = [ethereum.data, bsc.data].filter((result): result is FunderOnchainProofResult => Boolean(result));
  return {
    ethereum, bsc, results,
    isFetching: ethereum.isFetching || bsc.isFetching,
    isLoading: ethereum.isLoading || bsc.isLoading,
    hasError: ethereum.isError || bsc.isError || results.some((result) => result.error),
    ethTotal: sumFunderOnchainProofEthBalances(results),
    refetch: () => void Promise.all([ethereum.refetch(), bsc.refetch()]),
  };
}
function ethOnChain(results: FunderOnchainProofResult[], chainId: 1 | 56) {
  return results.find((result) => result.chainId === chainId)?.tokens.find((token) => token.symbol === 'ETH')?.balance ?? null;
}
function NetworkTags({ editor = false }: { editor?: boolean }) {
  return (
    <div className="flex flex-wrap gap-1.5" aria-label="默认展示的网络">
      {FUNDER_ONCHAIN_PROOF_NETWORKS.map((network) => (
        <span key={network.chainId} className="rounded-md border border-sky-200 bg-white px-2 py-1 text-[10px] font-medium text-sky-700">
          {network.shortLabel} · {editor ? 'ETH 自动读取' : network.chainId === 1 ? '主网 ETH' : 'ETH(BEP-20)'}
        </span>
      ))}
    </div>
  );
}
function EthSummary({ results, total, compact = false }: { results: FunderOnchainProofResult[]; total: string | null; compact?: boolean }) {
  return (
    <div className={`space-y-1.5 rounded-lg border border-sky-100 bg-white ${compact ? 'px-2 py-2' : 'px-3 py-2.5'}`}>
      <div className="flex min-w-0 items-center justify-between gap-3">
        <span className="flex shrink-0 items-center gap-1.5">
          <TokenIcon symbol="ETH" />
          <span className={`font-semibold text-gray-800 ${compact ? 'text-[10px]' : 'text-xs'}`}>ETH <span className="font-normal text-sky-600">跨链合计</span></span>
        </span>
        <span className={`min-w-0 truncate text-right font-mono font-semibold tabular-nums ${compact ? 'text-[10px]' : 'text-xs'} ${total === null ? 'text-gray-400' : 'text-gray-900'}`}>
          {total === null ? '暂未获取' : formatBalance(total)}
        </span>
      </div>
      {FUNDER_ONCHAIN_PROOF_NETWORKS.map((network) => {
        const result = results.find((item) => item.chainId === network.chainId);
        const balance = ethOnChain(results, network.chainId);
        return (
          <div key={network.chainId} className="flex min-w-0 items-center justify-between gap-2 border-t border-sky-50 pt-1.5">
            <span className="flex min-w-0 items-center gap-1.5 text-gray-500">
              <span className="shrink-0 rounded bg-sky-50 px-1 py-0.5 text-[9px] text-sky-700">{network.shortLabel}</span>
              <span className={`min-w-0 truncate ${compact ? 'text-[9px]' : 'text-[10px]'}`}>{network.chainId === 1 ? '主网 ETH' : 'ETH（BEP-20）'}</span>
            </span>
            <span className={`shrink-0 font-mono tabular-nums ${compact ? 'text-[10px]' : 'text-xs'} ${balance === null ? 'text-gray-400' : 'text-gray-700'}`}>
              {balance === null ? '暂未获取' : formatBalance(balance)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
async function copyAddress(address: string) {
  try {
    await navigator.clipboard.writeText(address);
    toast.success('地址已复制');
  } catch {
    toast.error('复制失败，请长按地址复制');
  }
}

type Props = {
  ledgerId: number;
  orderId?: number;
  segmentId?: string;
  /** 正式订单卡只读，不在列表自动创建证明。 */
  readOnly?: boolean;
  /** 联合子卡逐段展示；父卡本身不重复显示。 */
  compact?: boolean;
  className?: string;
  /** 仅新建窗口内暂存；保存订单后由父级关联正式证明。 */
  draftConfig?: FunderOnchainProofDraft | null;
  onSaveDraft?: (draft: FunderOnchainProofDraft) => void;
  /** 编辑窗口的实时配置；支持未保存订单与 -1 预览编号。 */
  onDraftChange?: (draft: FunderOnchainProofDraft | null) => void;
};
export function FunderOnchainProofView({ ledgerId, orderId, segmentId = '__primary__', compact = false, className = '', draftConfig = null }: Props) {
  const hasDraft = Boolean(draftConfig?.address);
  const configQuery = trpc.ledger.funderGetOnchainProof.useQuery(
    { ledgerId, orderId: orderId ?? 0, segmentId },
    { enabled: Number(orderId) > 0 && !hasDraft, staleTime: 30_000, retry: false },
  );
  const config = hasDraft ? draftConfig : configQuery.data;
  const address = normalizeFunderOnchainProofAddress(config?.address);
  const mainTokens = Array.from(new Set<FunderOnchainProofSymbol>(['ETH', ...(config?.tokens?.length ? config.tokens : FUNDER_ONCHAIN_PROOF_SYMBOLS)]));
  const reads = useProofReads(ledgerId, address, mainTokens);
  if ((Number(orderId) <= 0 && !address) || !address) return null;
  const { ethereum, results, isFetching, isLoading, hasError, ethTotal, refetch } = reads;
  const otherTokens = ethereum.data?.tokens.filter((token) => token.symbol !== 'ETH') ?? [];
  const latestUpdatedAt = results.reduce<number | null>((latest, result) => {
    if (!result.updatedAt) return latest;
    const time = new Date(result.updatedAt).getTime();
    return Number.isFinite(time) ? Math.max(latest ?? time, time) : latest;
  }, null);
  return (
    <section className={`min-w-0 overflow-hidden rounded-xl border border-sky-100 bg-sky-50/50 ${compact ? 'mt-3 space-y-2 p-2' : 'space-y-2 p-3'} ${className}`} aria-label="以太坊主网和 BSC 链上资产证明">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-800">
          <ShieldCheck size={13} className="shrink-0" /> {compact ? '链上证明' : '链上资产证明'}{Number(orderId) <= 0 && ' · 实时预览'}
        </div>
        <button type="button" onClick={refetch} disabled={isFetching}
          className="flex shrink-0 items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-1 text-[10px] text-sky-700 disabled:opacity-50" aria-label="刷新两链余额">
          <RefreshCw size={11} className={isFetching ? 'animate-spin' : ''} />{!compact && ' 刷新'}
        </button>
      </div>
      <div className="flex min-w-0 items-center gap-1 text-[10px] text-gray-500">
        <span className="min-w-0 flex-1 truncate font-mono">{compact ? `${config.address.slice(0, 6)}…${config.address.slice(-5)}` : config.address}</span>
        <button type="button" onClick={() => void copyAddress(config.address!)} className="shrink-0 p-0.5 text-sky-600" aria-label="复制地址"><Copy size={12} /></button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px]">
        {FUNDER_ONCHAIN_PROOF_NETWORKS.map((network) => (
          <a key={network.chainId} href={`${network.explorerUrl}/address/${config.address}`} target="_blank" rel="noopener noreferrer"
            className="flex shrink-0 items-center gap-1 text-sky-600">{network.explorerLabel}<ExternalLink size={10} /></a>
        ))}
      </div>
      {isLoading ? (
        <p className="py-1 text-xs text-gray-500">正在读取两链余额…</p>
      ) : (
        <>
          <EthSummary results={results} total={ethTotal} compact={compact} />
          {otherTokens.length > 0 && (
            <div className="space-y-1.5">
              {otherTokens.map((token) => (
                <div key={token.symbol} className="flex min-h-8 items-center justify-between gap-3 border-b border-sky-100/70 pb-1 last:border-0 last:pb-0">
                  <span className="flex shrink-0 items-center gap-1.5"><TokenIcon symbol={token.symbol} /><span className={compact ? 'text-[10px] font-semibold text-gray-700' : 'text-xs font-semibold text-gray-700'}>{token.symbol}</span></span>
                  <span className={`min-w-0 truncate text-right font-mono tabular-nums ${compact ? 'text-[10px]' : 'text-xs'} ${token.balance === null ? 'text-gray-400' : 'font-semibold text-gray-800'}`}>
                    {token.balance === null ? '暂未获取' : formatBalance(token.balance)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {hasError && <p className="text-[10px] leading-4 text-amber-700">部分链暂未获取，可点击刷新重试；失败不会计为 0。</p>}
      {!compact && <p className="text-[10px] leading-4 text-gray-500">
        {latestUpdatedAt !== null ? `链上读取于 ${new Date(latestUpdatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })} · ` : ''}
        ETH 合计为两链实际余额之和，其他币种为主网余额；不代表冻结或担保价值
      </p>}
    </section>
  );
}

export function FunderOnchainProofEditor({ ledgerId, orderId, segmentId = '__primary__', draftConfig = null, onSaveDraft, onDraftChange }: Props) {
  const utils = trpc.useUtils();
  const [draftAddress, setDraftAddress] = useState('');
  const [committedAddress, setCommittedAddress] = useState('');
  const [selected, setSelected] = useState<FunderOnchainProofSymbol[]>([...FUNDER_ONCHAIN_PROOF_SYMBOLS]);
  const [saving, setSaving] = useState(false);
  const draftChangeCallback = useRef(onDraftChange);
  draftChangeCallback.current = onDraftChange;
  const autoSelectedAddress = useRef<string | null>(null);
  const hydratedKey = useRef('');
  const configQuery = trpc.ledger.funderGetOnchainProof.useQuery(
    { ledgerId, orderId: orderId ?? 0, segmentId }, { enabled: Boolean(orderId), staleTime: 30_000, retry: false },
  );
  const reads = useProofReads(ledgerId, committedAddress, FUNDER_ONCHAIN_PROOF_SYMBOLS);
  const { ethereum: query, results, isFetching, isLoading, hasError, ethTotal, refetch } = reads;
  const saveMutation = trpc.ledger.funderSaveOnchainProof.useMutation();
  const config = configQuery.data;
  const configAddress = config?.address ?? '';
  useEffect(() => {
    const key = `${orderId ?? 'new'}:${segmentId}`;
    if (hydratedKey.current !== key) {
      hydratedKey.current = '';
      autoSelectedAddress.current = null;
      if (!orderId) {
        setDraftAddress('');
        setCommittedAddress('');
        setSelected([...FUNDER_ONCHAIN_PROOF_SYMBOLS]);
      }
    }
    if (!orderId) { hydratedKey.current = key; return; }
    if (hydratedKey.current === key || configQuery.isLoading) return;
    hydratedKey.current = key;
    const address = configAddress || '';
    setDraftAddress(address);
    setCommittedAddress(address);
    setSelected(Array.from(new Set<FunderOnchainProofSymbol>(['ETH', ...(address && config?.tokens?.length ? config.tokens : FUNDER_ONCHAIN_PROOF_SYMBOLS)])));
    autoSelectedAddress.current = null;
  }, [orderId, segmentId, configQuery.isLoading, configAddress, config?.tokens]);
  useEffect(() => {
    const address = normalizeFunderOnchainProofAddress(draftConfig?.address);
    if (orderId || !address || !draftConfig?.tokens.length) return;
    setDraftAddress(address);
    setCommittedAddress(address);
    setSelected(Array.from(new Set<FunderOnchainProofSymbol>(['ETH', ...draftConfig.tokens])));
    autoSelectedAddress.current = address;
  }, [orderId, segmentId, draftConfig?.address, draftConfig?.tokens.join(',')]);
  useEffect(() => {
    const address = normalizeFunderOnchainProofAddress(draftAddress);
    if (!address) { setCommittedAddress(''); return; }
    // 已保存地址立即查询；手工输入时短暂等待，避免完整后才自动读取失败。
    const timer = window.setTimeout(() => setCommittedAddress(address), address === configAddress ? 0 : 400);
    return () => window.clearTimeout(timer);
  }, [draftAddress, configAddress]);
  useEffect(() => {
    const address = normalizeFunderOnchainProofAddress(committedAddress);
    const result = query.data;
    if (!address || !result || result.address !== address || autoSelectedAddress.current === address) return;
    autoSelectedAddress.current = address;
    // ETH 始终展示两链，不参与网络/币种取消选择。其余币种按原有有余额规则勾选。
    setSelected(['ETH', ...result.tokens.filter((token) => token.symbol !== 'ETH' && token.balance !== null && token.balance !== '0').map((token) => token.symbol)]);
  }, [committedAddress, query.data]);
  const addressValid = Boolean(normalizeFunderOnchainProofAddress(draftAddress));
  const addressMatchesQuery = normalizeFunderOnchainProofAddress(draftAddress) === committedAddress;
  const hasBalance = Boolean(query.data?.tokens.some((token) => token.symbol !== 'ETH' && token.balance !== null && token.balance !== '0'))
    || results.some((result) => result.tokens.some((token) => token.balance !== null && token.balance !== '0'));
  const otherTokens = FUNDER_ONCHAIN_PROOF_TOKENS.filter((token) => token.symbol !== 'ETH');
  const savedTokens = Array.from(new Set(['ETH', ...(draftConfig?.tokens ?? [])])).sort().join(',');
  const selectedTokens = Array.from(new Set(['ETH', ...selected])).sort().join(',');
  useEffect(() => {
    const address = normalizeFunderOnchainProofAddress(draftAddress);
    draftChangeCallback.current?.(address ? { address, tokens: selectedTokens.split(',') as FunderOnchainProofSymbol[] } : null);
    return () => draftChangeCallback.current?.(null);
  }, [draftAddress, selectedTokens]);
  const draftSaved = !orderId && normalizeFunderOnchainProofAddress(draftConfig?.address) === normalizeFunderOnchainProofAddress(draftAddress)
    && Boolean(draftConfig?.address) && savedTokens === selectedTokens;
  async function saveProof() {
    if (!addressValid || saving) return;
    const address = normalizeFunderOnchainProofAddress(draftAddress)!;
    if (!orderId) {
      if (!onSaveDraft) { toast.error('当前窗口不能暂存，请刷新后重试'); return; }
      autoSelectedAddress.current = address;
      const tokens = Array.from(new Set<FunderOnchainProofSymbol>(['ETH', ...selected]));
      onSaveDraft({ address, tokens });
      setCommittedAddress(address);
      toast.success('证明配置已暂存，保存订单后自动关联');
      return;
    }
    setSaving(true);
    try {
      autoSelectedAddress.current = address;
      const saved = await saveMutation.mutateAsync({ ledgerId, orderId, segmentId, address, tokens: Array.from(new Set<FunderOnchainProofSymbol>(['ETH', ...selected])) });
      setSelected(saved.tokens);
      setCommittedAddress(address);
      utils.ledger.funderGetOnchainProof.invalidate({ ledgerId, orderId, segmentId });
      void utils.ledger.funderGetAssetOrders.invalidate({ ledgerId });
      toast.success('链上资产证明已保存');
    } catch (error: any) {
      toast.error(error?.message || '证明保存失败，请重试');
    } finally { setSaving(false); }
  }
  return (
    <section className="my-4 space-y-3 rounded-xl border border-sky-100 bg-sky-50/50 p-4" aria-label="以太坊主网和 BSC 链上资产证明工作区">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-sky-900"><ShieldCheck size={16} /> 链上资产证明</h3>
        <NetworkTags editor />
      </div>
      <p className="text-[11px] leading-5 text-gray-500">输入同一个公开钱包地址，自动展示以太坊主网和 BSC 上的 ETH，并合计两链余额。无需选择网络，也无需客户连接钱包、签名或私钥；请向客户核实地址归属。</p>
      <label className="block space-y-1.5 text-[11px] text-gray-600">
        <span>公开钱包地址</span>
        <input value={draftAddress} onChange={(event) => setDraftAddress(event.target.value.trim())}
          placeholder="0x 开头的 40 位以太坊地址" autoComplete="off" spellCheck={false} maxLength={42}
          className="w-full rounded-lg border border-sky-200 bg-white px-3 py-2.5 font-mono text-xs text-gray-800 outline-none focus:border-sky-500" />
      </label>
      {draftAddress && !addressValid && <p className="text-[11px] text-red-500">请输入完整有效的 42 位以太坊地址</p>}
      {addressValid && (
        <>
          <div className="flex items-center justify-between gap-2 border-b border-sky-100 pb-2 text-[11px]">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-sky-600">
              {FUNDER_ONCHAIN_PROOF_NETWORKS.map((network) => (
                <a key={network.chainId} href={`${network.explorerUrl}/address/${committedAddress || draftAddress}`} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1">{network.explorerLabel}<ExternalLink size={12} /></a>
              ))}
            </div>
            <button type="button" onClick={refetch} disabled={!addressMatchesQuery || isFetching}
              className="flex shrink-0 items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-1 text-[10px] text-sky-700 disabled:opacity-50">
              <RefreshCw size={11} className={isFetching ? 'animate-spin' : ''} /> 刷新
            </button>
          </div>
          {!addressMatchesQuery || isLoading ? (
            <p className="py-2 text-xs text-gray-500">正在读取两链 ETH 和支持币种…</p>
          ) : (
            <>
              <EthSummary results={results} total={ethTotal} />
              <div className="space-y-1">
                <div className="mb-1 flex justify-between gap-2 text-[10px] text-gray-500"><span>勾选要在订单左侧展示的币种</span><span>实际链上余额</span></div>
                <div className="flex items-center justify-between gap-2 rounded-lg border border-sky-200 bg-white px-2.5 py-2">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-sky-500 bg-sky-600 text-white" aria-hidden="true"><Check size={11} /></span>
                    <TokenIcon symbol="ETH" /><span className="text-xs font-semibold text-gray-700">ETH</span>
                    <span className="text-[9px] text-sky-600">两链自动</span>
                  </span>
                  <span className={`shrink-0 font-mono text-xs tabular-nums ${ethTotal === null ? 'text-gray-400' : 'font-semibold text-gray-800'}`}>{ethTotal === null ? '暂未获取' : formatBalance(ethTotal)}</span>
                </div>
                {otherTokens.map((token) => {
                  const balance = query.data?.tokens.find((item) => item.symbol === token.symbol);
                  const checked = selected.includes(token.symbol);
                  return (
                    <label key={token.symbol} className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${checked ? 'border-sky-200 bg-white' : 'border-transparent bg-white/60'}`}>
                      <span className="flex min-w-0 items-center gap-2">
                        <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? 'border-sky-500 bg-sky-600 text-white' : 'border-gray-300 bg-white'}`}>{checked && <Check size={11} />}</span>
                        <input type="checkbox" className="sr-only" checked={checked} onChange={() => setSelected((previous) => checked ? previous.filter((symbol) => symbol !== token.symbol) : [...previous, token.symbol])} />
                        <TokenIcon symbol={token.symbol} /><span className="text-xs font-semibold text-gray-700">{token.symbol}</span>
                      </span>
                      <span className={`min-w-0 break-all text-right font-mono text-xs tabular-nums ${balance?.balance == null ? 'text-gray-400' : balance.balance === '0' ? 'text-gray-500' : 'font-semibold text-gray-800'}`}>{balance?.balance == null ? '暂未获取' : formatBalance(balance.balance)}</span>
                    </label>
                  );
                })}
              </div>
              {hasError && <p className="text-[11px] text-amber-700">部分链读取失败，仍可保存配置；失败不会计为 0，请点击刷新重试。</p>}
              <p className="text-[10px] leading-4 text-gray-500">{hasBalance ? '已默认勾选有余额的主网其他币种，可手动调整；ETH 固定显示两链。' : 'ETH 已自动显示两链；主网其他币种当前暂无余额，可手动勾选。'}</p>
            </>
          )}
        </>
      )}
      <div className="space-y-2 border-t border-sky-100 pt-3">
        <p className="text-[10px] leading-4 text-gray-500">主网支持 ETH / USDT / USDC / WBTC / LINK；BSC 固定增加 ETH(BEP-20)。ETH 合计只是两链实际余额相加，不代表冻结、共享担保或计息金额。</p>
        {draftSaved && <p className="rounded-lg bg-sky-100/70 px-3 py-2 text-[11px] text-sky-800" role="status">证明已暂存，保存下方订单后自动正式关联。</p>}
        <button type="button" disabled={!addressValid || saving || saveMutation.isPending} onClick={() => void saveProof()}
          className="flex w-full items-center justify-center gap-2 rounded-lg !bg-sky-600 px-3 py-2.5 text-sm font-semibold !text-white transition-colors hover:!bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? '保存中…' : orderId ? '保存链上资产证明' : draftSaved ? '更新暂存配置' : '暂存链上资产证明'}
        </button>
        {!orderId && <p className="text-center text-[10px] text-gray-500">先暂存地址和展示币种；点击下方保存订单后，自动关联正式证明。</p>}
      </div>
    </section>
  );
}
