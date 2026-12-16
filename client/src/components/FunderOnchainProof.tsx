import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, RefreshCw, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';
import { trpc } from '@/lib/trpc';
import { getCryptoAssetIconSrc } from '@/lib/cryptoAssetIcons';
import {
  FUNDER_ONCHAIN_PROOF_SYMBOLS,
  FUNDER_ONCHAIN_PROOF_TOKENS,
  normalizeFunderOnchainProofAddress,
  type FunderOnchainProofSymbol,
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
};
export function FunderOnchainProofView({ ledgerId, orderId, segmentId = '__primary__', compact = false, className = '' }: Props) {
  const configQuery = trpc.ledger.funderGetOnchainProof.useQuery(
    { ledgerId, orderId: orderId ?? 0, segmentId },
    { enabled: Boolean(orderId), staleTime: 30_000, retry: false },
  );
  const config = configQuery.data;
  const hasAddress = Boolean(normalizeFunderOnchainProofAddress(config?.address));
  const tokens = config?.tokens?.length ? config.tokens : [...FUNDER_ONCHAIN_PROOF_SYMBOLS];
  const query = trpc.ledger.funderReadOnchainBalances.useQuery(
    { ledgerId, address: config?.address ?? '', tokens },
    {
      enabled: hasAddress,
      refetchInterval: hasAddress ? 60_000 : false,
      refetchOnWindowFocus: true,
      retry: false,
      staleTime: 30_000,
    },
  );
  if (!orderId || !config?.address) return null;
  const result = query.data;
  return (
    <section className={`min-w-0 overflow-hidden rounded-xl border border-sky-100 bg-sky-50/50 ${compact ? 'mt-3 space-y-1.5 p-2' : 'space-y-2 p-3'} ${className}`} aria-label="以太坊链上资产证明">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-800">
          <ShieldCheck size={13} className="shrink-0" /> {compact ? '链上证明' : '链上资产证明'}
          {!compact && <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-normal text-sky-600">Ethereum</span>}
        </div>
        <button type="button" onClick={() => void query.refetch()} disabled={query.isFetching}
          className="flex shrink-0 items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-1 text-[10px] text-sky-700 disabled:opacity-50" aria-label="刷新链上余额">
          <RefreshCw size={11} className={query.isFetching ? 'animate-spin' : ''} />{!compact && ' 刷新'}
        </button>
      </div>
      <div className="flex min-w-0 items-center gap-1 text-[10px] text-gray-500">
        <span className="min-w-0 flex-1 truncate font-mono">{compact ? `${config.address.slice(0, 6)}…${config.address.slice(-5)}` : config.address}</span>
        <button type="button" onClick={() => void copyAddress(config.address!)} className="shrink-0 p-0.5 text-sky-600" aria-label="复制地址"><Copy size={12} /></button>
        <a href={`https://etherscan.io/address/${config.address}`} target="_blank" rel="noopener noreferrer"
          className="flex shrink-0 items-center gap-0.5 text-sky-600">Etherscan <ExternalLink size={10} /></a>
      </div>
      {query.isLoading ? (
        <p className="py-1 text-xs text-gray-500">正在读取以太坊余额…</p>
      ) : result?.error || query.isError || !result ? (
        <p className="text-xs text-amber-700">暂未获取 · 可点击刷新重试</p>
      ) : (
        <div className="space-y-1.5">
          {result.tokens.map((token) => (
            <div key={token.symbol} className="flex min-h-8 items-center justify-between gap-3 border-b border-sky-100/70 pb-1 last:border-0 last:pb-0">
              <span className="flex shrink-0 items-center gap-1.5"><TokenIcon symbol={token.symbol} /><span className={compact ? 'text-[10px] font-semibold text-gray-700' : 'text-xs font-semibold text-gray-700'}>{token.symbol}</span></span>
              <span className={`min-w-0 truncate text-right font-mono tabular-nums ${compact ? 'text-[10px]' : 'text-xs'} ${token.balance === null ? 'text-gray-400' : 'font-semibold text-gray-800'}`}>
                {token.balance === null ? '暂未获取' : formatBalance(token.balance)}
              </span>
            </div>
          ))}
        </div>
      )}
      {!compact && <p className="text-[10px] leading-4 text-gray-500">
        {result?.updatedAt ? `链上读取于 ${new Date(result.updatedAt).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })} · ` : ''}
        公开地址实时余额，不代表冻结或担保价值
      </p>}
    </section>
  );
}

export function FunderOnchainProofEditor({ ledgerId, orderId, segmentId = '__primary__' }: Props) {
  const utils = trpc.useUtils();
  const [draftAddress, setDraftAddress] = useState('');
  const [committedAddress, setCommittedAddress] = useState('');
  const [selected, setSelected] = useState<FunderOnchainProofSymbol[]>([...FUNDER_ONCHAIN_PROOF_SYMBOLS]);
  const [saving, setSaving] = useState(false);
  const autoSelectedAddress = useRef<string | null>(null);
  const hydratedKey = useRef('');
  const configQuery = trpc.ledger.funderGetOnchainProof.useQuery(
    { ledgerId, orderId: orderId ?? 0, segmentId }, { enabled: Boolean(orderId), staleTime: 30_000, retry: false },
  );
  const query = trpc.ledger.funderReadOnchainBalances.useQuery(
    { ledgerId, address: committedAddress, tokens: [...FUNDER_ONCHAIN_PROOF_SYMBOLS] },
    { enabled: Boolean(normalizeFunderOnchainProofAddress(committedAddress)), refetchInterval: 60_000, refetchOnWindowFocus: true, retry: false, staleTime: 30_000 },
  );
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
    setSelected(address ? config?.tokens ?? [] : [...FUNDER_ONCHAIN_PROOF_SYMBOLS]);
    autoSelectedAddress.current = null;
  }, [orderId, segmentId, configQuery.isLoading, configAddress, config?.tokens]);
  useEffect(() => {
    const address = normalizeFunderOnchainProofAddress(draftAddress);
    if (!address) { setCommittedAddress(''); return; }
    // 已保存的完整地址立即查询；手工输入时短暂等待，避免 42 字符完整后才自动读取失败。
    const timer = window.setTimeout(() => setCommittedAddress(address), address === configAddress ? 0 : 400);
    return () => window.clearTimeout(timer);
  }, [draftAddress, configAddress]);
  useEffect(() => {
    const address = normalizeFunderOnchainProofAddress(committedAddress);
    const result = query.data;
    if (!address || !result || result.address !== address || autoSelectedAddress.current === address) return;
    autoSelectedAddress.current = address;
    setSelected(result.tokens.filter((token) => token.balance !== null && token.balance !== '0').map((token) => token.symbol));
  }, [committedAddress, query.data]);
  const addressValid = Boolean(normalizeFunderOnchainProofAddress(draftAddress));
  const addressMatchesQuery = normalizeFunderOnchainProofAddress(draftAddress) === committedAddress;
  const hasBalance = Boolean(query.data?.tokens.some((token) => token.balance !== null && token.balance !== '0'));
  async function saveProof() {
    if (!orderId || !addressValid || !selected.length || saving) return;
    setSaving(true);
    try {
      const address = normalizeFunderOnchainProofAddress(draftAddress)!;
      autoSelectedAddress.current = address;
      const saved = await saveMutation.mutateAsync({ ledgerId, orderId, segmentId, address, tokens: selected });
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
    <section className="space-y-3 rounded-xl border border-sky-100 bg-sky-50/50 p-4" aria-label="以太坊链上资产证明工作区">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-sky-900"><ShieldCheck size={16} /> 链上资产证明</h3>
        <span className="rounded-md border border-sky-200 bg-white px-2 py-1 text-[10px] text-sky-700">Ethereum · 以太坊主网</span>
      </div>
      <p className="text-[11px] leading-5 text-gray-500">复制公开钱包地址即可读取余额。无需客户连接钱包、签名或私钥；请向客户核实地址归属。</p>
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
            <span className="flex min-w-0 items-center gap-2 text-sky-600">
              <a href={`https://etherscan.io/address/${committedAddress || draftAddress}`} target="_blank" rel="noopener noreferrer" className="flex shrink-0 items-center gap-1">链上核对 <ExternalLink size={12} /></a>
              <span className="text-gray-400">Etherscan 公开查询</span>
            </span>
            <button type="button" onClick={() => void query.refetch()} disabled={!addressMatchesQuery || query.isFetching}
              className="flex shrink-0 items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-1 text-[10px] text-sky-700 disabled:opacity-50">
              <RefreshCw size={11} className={query.isFetching ? 'animate-spin' : ''} /> 刷新
            </button>
          </div>
          {!addressMatchesQuery || query.isLoading ? (
            <p className="py-2 text-xs text-gray-500">正在读取支持币种和余额…</p>
          ) : query.data?.error || query.isError || !query.data ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
              暂未获取余额，请刷新重试。可先保存地址与币种，余额不会计为 0。
            </div>
          ) : (
            <div className="space-y-1">
              <div className="mb-1 flex justify-between text-[10px] text-gray-500"><span>勾选要在订单左侧展示的币种</span><span>实际链上余额</span></div>
              {query.data.tokens.map((token) => {
                const checked = selected.includes(token.symbol);
                return (
                  <label key={token.symbol} className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${checked ? 'border-sky-200 bg-white' : 'border-transparent bg-white/60'}`}>
                    <span className="flex min-w-0 items-center gap-2">
                      <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? 'border-sky-500 bg-sky-600 text-white' : 'border-gray-300 bg-white'}`}>{checked && <Check size={11} />}</span>
                      <input type="checkbox" className="sr-only" checked={checked} onChange={() => setSelected((previous) => checked ? previous.filter((symbol) => symbol !== token.symbol) : [...previous, token.symbol])} />
                      <TokenIcon symbol={token.symbol} /><span className="text-xs font-semibold text-gray-700">{token.symbol}</span>
                    </span>
                    <span className={`min-w-0 break-all text-right font-mono text-xs tabular-nums ${token.balance === null ? 'text-gray-400' : token.balance === '0' ? 'text-gray-500' : 'font-semibold text-gray-800'}`}>{token.balance === null ? '暂未获取' : formatBalance(token.balance)}</span>
                  </label>
                );
              })}
            </div>
          )}
          {addressMatchesQuery && query.data && !query.data.error && (
            <p className="text-[10px] leading-4 text-gray-500">{hasBalance ? '已默认勾选有余额的币种，可手动调整。' : '此地址当前所选主网币种暂无余额，可手动勾选币种。'}</p>
          )}
        </>
      )}
      <div className="space-y-2 border-t border-sky-100 pt-3">
        <p className="text-[10px] leading-4 text-gray-500">证明表示公开地址在以太坊主网持有多少，不代表冻结、共享担保或计息金额。支持 ETH / USDT / USDC / WBTC / LINK；其他链和代币暂不显示。</p>
        <button type="button" disabled={!orderId || !addressValid || !selected.length || saving || saveMutation.isPending} onClick={() => void saveProof()}
          className="flex w-full items-center justify-center gap-2 rounded-lg !bg-sky-600 px-3 py-2.5 text-sm font-semibold !text-white transition-colors hover:!bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? '保存中…' : '保存链上资产证明'}
        </button>
        {!orderId && <p className="text-center text-[10px] text-gray-500">可先查询；提交并保存订单后，再保存证明展示配置。</p>}
        {orderId && !selected.length && <p className="text-center text-[10px] text-gray-500">请至少勾选一个要展示的币种。</p>}
      </div>
    </section>
  );
}
