import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Copy, ExternalLink, Plus, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { trpc } from '@/lib/trpc';
import { getCryptoAssetIconSrc } from '@/lib/cryptoAssetIcons';
import {
  FUNDER_ONCHAIN_PROOF_BSC_SYMBOLS,
  FUNDER_ONCHAIN_PROOF_MAX_ADDRESSES,
  FUNDER_ONCHAIN_PROOF_NETWORKS,
  FUNDER_ONCHAIN_PROOF_SYMBOLS,
  FUNDER_ONCHAIN_PROOF_TOKENS,
  normalizeFunderOnchainProofAddress,
  normalizeFunderOnchainProofAddresses,
  type FunderOnchainProofDraft,
  type FunderOnchainProofSymbol,
  type FunderOnchainProofResult,
} from '@shared/funder-onchain-proof';

const MAINNET_TOKENS = FUNDER_ONCHAIN_PROOF_TOKENS.map((token) => token.symbol);
const REFRESH = { refetchInterval: 180_000, refetchOnWindowFocus: true, retry: false, staleTime: 30_000 } as const;
/** 每个币种读取的网络：ETH/USDT/USDC/WBTC 读两链，BNB 只读 BSC，LINK 只读主网。 */
const SYMBOL_CHAINS: Record<FunderOnchainProofSymbol, (1 | 56)[]> = {
  ETH: [1, 56], BNB: [56], B2: [56], USDT: [1, 56], USDC: [1, 56], WBTC: [1, 56], LINK: [1],
  DAI: [1], USDe: [1, 56], PYUSD: [1], UNI: [1], AAVE: [1], LDO: [1], CRV: [1], MKR: [1], PAXG: [1], XAUt: [1],
  FDUSD: [56], BUSD: [56], SOL: [56], XRP: [56], DOGE: [56], ADA: [56],
};
const DISPLAY_ORDER: FunderOnchainProofSymbol[] = [
  'ETH', 'BNB', 'B2',
  'USDT', 'USDC', 'DAI', 'USDe', 'PYUSD', 'FDUSD', 'BUSD',
  'WBTC', 'PAXG', 'XAUt', 'LINK', 'UNI', 'AAVE', 'LDO', 'CRV', 'MKR',
  'SOL', 'XRP', 'DOGE', 'ADA',
];

function networkLabel(chainId: 1 | 56) {
  return FUNDER_ONCHAIN_PROOF_NETWORKS.find((network) => network.chainId === chainId)!.shortLabel;
}
function formatBalance(value: string) {
  if (!/^\d+(\.\d+)?$/.test(value)) return '暂未获取';
  const [integer, fraction] = value.split('.');
  if (!fraction) return integer;
  return `${integer}.${fraction.slice(0, 8).replace(/0+$/, '')}`.replace(/\.$/, '');
}
function toBig(value: string, decimals: number): bigint | null {
  if (!/^\d+(\.\d+)?$/.test(value)) return null;
  const [integer, fraction = ''] = value.split('.');
  try { return BigInt(integer) * 10n ** BigInt(decimals) + BigInt(((fraction + '0'.repeat(decimals)).slice(0, decimals)) || '0'); } catch { return null; }
}
function fromBig(value: bigint, decimals: number): string {
  const base = 10n ** BigInt(decimals);
  const integer = value / base;
  const fraction = (value % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return fraction ? `${integer}.${fraction}` : integer.toString();
}
function isPositive(value: string) {
  const big = toBig(value, 8);
  return big !== null && big > 0n;
}
function formatUsd(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '—';
  if (value > 0 && value < 0.01) return '<$0.01';
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
function formatAgo(iso: string | null): string {
  if (!iso) return '暂未获取';
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff)) return '暂未获取';
  if (diff < 60_000) return '刚刚';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} 分钟前`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} 小时前`;
  if (diff < 30 * 86_400_000) return `${Math.floor(diff / 86_400_000)} 天前`;
  return new Date(iso).toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
}
function TokenIcon({ symbol, size = 24 }: { symbol: FunderOnchainProofSymbol; size?: number }) {
  const src = getCryptoAssetIconSrc(symbol === 'WBTC' ? 'BTC' : symbol);
  return src ? (
    <img src={src} alt={symbol} width={size} height={size} className="shrink-0 rounded-full" style={{ width: size, height: size }} loading="lazy" />
  ) : (
    <span className="flex shrink-0 items-center justify-center rounded-full border border-sky-200 bg-sky-50 text-[9px] font-bold text-sky-700" style={{ width: size, height: size }}>{symbol.slice(0, 2)}</span>
  );
}
/** 币种所在网络的小标签：同一币种跨两条链时并排显示两个标签。 */
function ChainTags({ networks }: { networks: string[] }) {
  return (
    <span className="flex shrink-0 items-center gap-0.5">
      {networks.map((network) => (
        <span key={network} className="px-1 text-[9px] font-bold leading-4"
          style={{ borderRadius: '4px', color: '#6B7280', backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB' }}>{network}</span>
      ))}
    </span>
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
// 单行自适应地址：按实际可用宽度计算可容纳字符数，放不下时只省略中间最少的部分。
function AdaptiveAddress({ address }: { address: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [text, setText] = useState(() => (address.length > 24 ? `${address.slice(0, 10)}…${address.slice(-8)}` : address));
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const width = el.clientWidth;
      if (!width) return;
      const charWidth = 11 * 0.602;
      const maxChars = Math.max(6, Math.floor(width / charWidth));
      if (address.length <= maxChars) { setText(address); return; }
      const remain = maxChars - 1;
      const tail = Math.ceil(remain / 2);
      const head = remain - tail;
      setText(`${address.slice(0, head)}…${address.slice(-tail)}`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [address]);
  return <span ref={ref} title={address} className="min-w-0 flex-1 overflow-hidden whitespace-nowrap text-right font-mono text-[11px] text-[#4B5563]">{text}</span>;
}

/** 每个地址独立读取两链余额与主网档案；多个地址的结果在展示层合并。 */
function useProofReads(ledgerId: number, addresses: string[]) {
  const enabled = addresses.length > 0;
  const prices = trpc.ledger.funderGetOnchainPrices.useQuery({ ledgerId }, { enabled, ...REFRESH });
  const queries = trpc.useQueries((t) => addresses.flatMap((address) => [
    t.ledger.funderReadOnchainBalances({ ledgerId, address, tokens: MAINNET_TOKENS, chainId: 1 }, { enabled, ...REFRESH }),
    t.ledger.funderReadOnchainBalances({ ledgerId, address, tokens: [...FUNDER_ONCHAIN_PROOF_BSC_SYMBOLS], chainId: 56 }, { enabled, ...REFRESH }),
    t.ledger.funderReadOnchainProfile({ ledgerId, address }, { enabled, ...REFRESH }),
  ]));
  const perAddress = addresses.map((address, index) => ({
    address,
    main: queries[index * 3],
    bsc: queries[index * 3 + 1],
    profile: queries[index * 3 + 2],
  }));
  const results: FunderOnchainProofResult[] = perAddress.flatMap(({ main, bsc }) => [main.data, bsc.data])
    .filter((result): result is FunderOnchainProofResult => Boolean(result));
  return {
    prices,
    perAddress,
    results,
    isFetching: prices.isFetching || queries.some((query) => query.isFetching),
    isLoading: enabled && (perAddress.some(({ main, bsc }) => main.isLoading || bsc.isLoading)),
    hasError: results.some((result) => result.error) || perAddress.some(({ main, bsc, profile }) => main.isError || bsc.isError || profile.isError),
    refetch: () => void Promise.all([prices.refetch(), ...queries.map((query) => query.refetch())]),
  };
}
type ProofReads = ReturnType<typeof useProofReads>;

/** 单币种跨全部地址、全部网络合计；任一读取失败则合计为 null（失败不计为 0）。 */
function symbolTotal(reads: ProofReads, symbol: FunderOnchainProofSymbol) {
  const chains = SYMBOL_CHAINS[symbol];
  let total: bigint | null = 0n;
  const positiveChains = new Set<1 | 56>();
  let anyKnown = false;
  for (const { main, bsc } of reads.perAddress) {
    for (const chainId of chains) {
      const result = chainId === 1 ? main.data : bsc.data;
      if (!result || result.error) { total = null; continue; }
      const balance = result.tokens.find((token) => token.symbol === symbol)?.balance ?? null;
      if (balance === null) { total = null; continue; }
      anyKnown = true;
      if (isPositive(balance)) positiveChains.add(chainId);
      const big = toBig(balance, 18);
      if (total !== null && big !== null) total += big;
    }
  }
  const tags = chains.filter((chainId) => positiveChains.has(chainId)).map(networkLabel);
  return {
    total: total === null || !anyKnown ? null : fromBig(total, 18),
    tags: tags.length ? tags : [networkLabel(chains[0])],
  };
}
function usdOf(reads: ProofReads, symbol: FunderOnchainProofSymbol, total: string | null) {
  const price = reads.prices.data?.prices[symbol === 'WBTC' ? 'BTC' : symbol];
  if (total === null || !Number.isFinite(price)) return null;
  const value = Number(total) * (price as number);
  return Number.isFinite(value) ? value : null;
}

type Props = {
  ledgerId: number;
  orderId?: number;
  segmentId?: string;
  /** 联合子卡逐段展示；父卡本身不重复显示。 */
  compact?: boolean;
  /** 横贯订单卡左右两栏的扁平版式（与 compact 配合使用）。 */
  wide?: boolean;
  className?: string;
  /** 仅新建窗口内暂存；保存订单后由父级关联正式证明。 */
  draftConfig?: FunderOnchainProofDraft | null;
  onSaveDraft?: (draft: FunderOnchainProofDraft) => void;
  /** 编辑窗口的实时配置；支持未保存订单与 -1 预览编号。 */
  onDraftChange?: (draft: FunderOnchainProofDraft | null) => void;
};

function ExplorerLinks({ address }: { address: string }) {
  return (
    <span className="flex min-w-0 items-center justify-end gap-2.5 text-[11px]">
      {FUNDER_ONCHAIN_PROOF_NETWORKS.map((network) => (
        <a key={network.chainId} href={`${network.explorerUrl}/address/${address}`} target="_blank" rel="noopener noreferrer"
          className="flex shrink-0 items-center gap-0.5 text-sky-600">{network.explorerLabel}<ExternalLink size={10} /></a>
      ))}
    </span>
  );
}
const rowClass = 'flex min-w-0 items-center justify-between gap-2';
const labelClass = 'shrink-0 text-gray-400';

export function FunderOnchainProofView({ ledgerId, orderId, segmentId = '__primary__', className = '', draftConfig = null }: Props) {
  const hasDraft = Boolean(draftConfig?.addresses?.length);
  const configQuery = trpc.ledger.funderGetOnchainProof.useQuery(
    { ledgerId, orderId: orderId ?? 0, segmentId },
    { enabled: Number(orderId) > 0 && !hasDraft, staleTime: 30_000, retry: false },
  );
  const config = hasDraft ? draftConfig : configQuery.data;
  const addresses = normalizeFunderOnchainProofAddresses(config?.addresses?.length ? config.addresses : config?.address ? [config.address] : []) ?? [];
  const reads = useProofReads(ledgerId, addresses);
  if (addresses.length === 0) return null;
  const rows: ReactNode[] = [];
  addresses.forEach((address, index) => rows.push(
    <div key={`address-${address}`} className={rowClass}>
      <span className={labelClass}>链上钱包{addresses.length > 1 ? ` ${index + 1}` : ''}{Number(orderId) <= 0 ? '（预览）' : ''}</span>
      <span className="flex min-w-0 flex-1 items-center justify-end gap-0.5">
        <AdaptiveAddress address={address} />
        <button type="button" onClick={() => void copyAddress(address)} className="shrink-0 p-0.5 text-sky-600" aria-label="复制地址"><Copy size={11} /></button>
      </span>
    </div>,
  ));
  if (!reads.isLoading) {
    // 规则：为 0 或暂未获取的行默认隐藏，只显示有数据的币种。
    let totalUsd = 0;
    let anyUsd = false;
    let usdComplete = true;
    for (const symbol of DISPLAY_ORDER) {
      const { total, tags } = symbolTotal(reads, symbol);
      if (total === null || !isPositive(total)) { if (total === null) usdComplete = false; continue; }
      const usd = usdOf(reads, symbol, total);
      if (usd === null) usdComplete = false; else { totalUsd += usd; anyUsd = true; }
      rows.push(
        <div key={`token-${symbol}`} className={rowClass}>
          <span className={`flex shrink-0 items-center gap-1 text-gray-400`}>
            <TokenIcon symbol={symbol} size={14} />{symbol}<ChainTags networks={tags} />
          </span>
          <span className="min-w-0 truncate text-right font-mono font-semibold tabular-nums text-gray-900">{formatBalance(total)}</span>
        </div>,
      );
    }
    if (anyUsd) rows.push(
      <div key="usd-total" className={`${rowClass} border-t border-gray-100 pt-1`}>
        <span className={labelClass}>估值合计</span>
        <span className="min-w-0 truncate text-right font-mono font-semibold tabular-nums text-gray-900">{usdComplete ? '' : '≈ '}{formatUsd(totalUsd)}</span>
      </div>,
    );
    const lastAt = reads.perAddress.reduce<number | null>((latest, { profile }) => {
      const time = profile.data?.lastActivityAt ? new Date(profile.data.lastActivityAt).getTime() : NaN;
      return Number.isFinite(time) ? Math.max(latest ?? time, time) : latest;
    }, null);
    const nonce = reads.perAddress.reduce<number | null>((sum, { profile }) => {
      if (!profile.data) return sum;
      return [1, 56].reduce<number | null>((acc, chainId) => {
        const value = profile.data!.nonce[chainId as 1 | 56];
        return value === null || acc === null ? null : acc + value;
      }, sum ?? 0);
    }, 0);
    if (lastAt !== null) rows.push(
      <div key="last" className={rowClass}>
        <span className={labelClass}>最近交易</span>
        <span className="min-w-0 truncate text-right text-gray-700">{formatAgo(new Date(lastAt).toISOString())}</span>
      </div>,
    );
    if (nonce !== null && nonce > 0) rows.push(
      <div key="nonce" className={rowClass}>
        <span className={labelClass}>发出交易</span>
        <span className="min-w-0 truncate text-right text-gray-700">{nonce} 笔</span>
      </div>,
    );
  }
  addresses.forEach((address, index) => rows.push(
    <div key={`explorer-${address}`} className={`${rowClass} border-t border-gray-100 pt-1`}>
      <span className={labelClass}>区块浏览器{addresses.length > 1 ? ` ${index + 1}` : ''}</span>
      <ExplorerLinks address={address} />
    </div>,
  ));
  return (
    <div className={`text-xs ${className}`} aria-label="链上钱包与两链资产">
      {reads.isLoading ? <p className="text-[11px] text-gray-400">正在读取两链余额…</p> : <div className="space-y-1">{rows}</div>}
      {reads.hasError && <p className="mt-1 text-[10px] leading-4 text-amber-700">部分链暂未获取；失败不会计为 0。</p>}
    </div>
  );
}

export function FunderOnchainProofEditor({ ledgerId, orderId, segmentId = '__primary__', draftConfig = null, onSaveDraft, onDraftChange }: Props) {
  const utils = trpc.useUtils();
  const [draftAddresses, setDraftAddresses] = useState<string[]>(['']);
  const [committed, setCommitted] = useState<string[]>([]);
  const [selected, setSelected] = useState<FunderOnchainProofSymbol[]>([...FUNDER_ONCHAIN_PROOF_SYMBOLS]);
  const [saving, setSaving] = useState(false);
  const draftChangeCallback = useRef(onDraftChange);
  draftChangeCallback.current = onDraftChange;
  const autoSelectedFor = useRef('');
  const hydratedKey = useRef('');
  const configQuery = trpc.ledger.funderGetOnchainProof.useQuery(
    { ledgerId, orderId: orderId ?? 0, segmentId }, { enabled: Boolean(orderId), staleTime: 30_000, retry: false },
  );
  const reads = useProofReads(ledgerId, committed);
  const { prices, isFetching, isLoading, hasError, refetch } = reads;
  const saveMutation = trpc.ledger.funderSaveOnchainProof.useMutation();
  const config = configQuery.data;
  const configAddresses = (config?.addresses?.length ? config.addresses : config?.address ? [config.address] : []).join(',');

  useEffect(() => {
    const key = `${orderId ?? 'new'}:${segmentId}`;
    if (hydratedKey.current !== key) {
      hydratedKey.current = '';
      autoSelectedFor.current = '';
      if (!orderId) {
        setDraftAddresses(['']);
        setCommitted([]);
        setSelected([...FUNDER_ONCHAIN_PROOF_SYMBOLS]);
      }
    }
    if (!orderId) { hydratedKey.current = key; return; }
    if (hydratedKey.current === key || configQuery.isLoading) return;
    hydratedKey.current = key;
    const list = configAddresses ? configAddresses.split(',') : [''];
    setDraftAddresses(list);
    setCommitted(configAddresses ? list : []);
    setSelected(Array.from(new Set<FunderOnchainProofSymbol>(['ETH', ...(configAddresses && config?.tokens?.length ? config.tokens : FUNDER_ONCHAIN_PROOF_SYMBOLS)])));
    autoSelectedFor.current = '';
  }, [orderId, segmentId, configQuery.isLoading, configAddresses, config?.tokens]);
  useEffect(() => {
    const list = normalizeFunderOnchainProofAddresses(draftConfig?.addresses ?? []);
    if (orderId || !list || !draftConfig?.tokens.length) return;
    setDraftAddresses(list);
    setCommitted(list);
    setSelected(Array.from(new Set<FunderOnchainProofSymbol>(['ETH', ...draftConfig.tokens])));
    autoSelectedFor.current = list.join(',');
  }, [orderId, segmentId, (draftConfig?.addresses ?? []).join(','), draftConfig?.tokens.join(',')]);

  const nonEmpty = draftAddresses.map((address) => address.trim()).filter(Boolean);
  const addressesValid = nonEmpty.length >= 1 && nonEmpty.every((address) => Boolean(normalizeFunderOnchainProofAddress(address)))
    && nonEmpty.length <= FUNDER_ONCHAIN_PROOF_MAX_ADDRESSES;
  const hasEmptyRow = nonEmpty.length !== draftAddresses.length;
  const canSave = addressesValid && !hasEmptyRow;
  const normalizedKey = (normalizeFunderOnchainProofAddresses(nonEmpty) ?? []).join(',');
  useEffect(() => {
    if (!normalizedKey) { setCommitted([]); return; }
    const list = normalizedKey.split(',');
    const savedKey = configAddresses;
    const timer = window.setTimeout(() => setCommitted(list), list.join(',') === savedKey ? 0 : 400);
    return () => window.clearTimeout(timer);
  }, [normalizedKey, configAddresses]);
  const committedKey = committed.join(',');
  useEffect(() => {
    if (!committedKey || !committed.length || autoSelectedFor.current === committedKey) return;
    if (reads.perAddress.some(({ main }) => main.isLoading)) return;
    autoSelectedFor.current = committedKey;
    // 任意地址上有余额的币种默认勾选；ETH 始终显示。
    const withBalance = DISPLAY_ORDER.filter((symbol) => symbol !== 'ETH' && isPositive(symbolTotal(reads, symbol).total ?? '0'));
    setSelected(['ETH', ...withBalance]);
  }, [committedKey, committed.length, reads.perAddress.map(({ main }) => main.data?.updatedAt ?? main.isLoading).join(',')]);

  const savedTokens = Array.from(new Set(['ETH', ...(draftConfig?.tokens ?? [])])).sort().join(',');
  const selectedTokens = Array.from(new Set(['ETH', ...selected])).sort().join(',');
  const draftSaved = !orderId && Boolean(draftConfig?.addresses?.length) && (draftConfig?.addresses ?? []).join(',') === normalizedKey && savedTokens === selectedTokens;
  useEffect(() => {
    draftChangeCallback.current?.(canSave && normalizedKey
      ? { addresses: normalizedKey.split(','), address: normalizedKey.split(',')[0], tokens: selectedTokens.split(',') as FunderOnchainProofSymbol[] }
      : null);
    return () => draftChangeCallback.current?.(null);
  }, [canSave, normalizedKey, selectedTokens]);

  async function saveProof() {
    if (!canSave || saving) return;
    const addresses = normalizedKey.split(',');
    const tokens = Array.from(new Set<FunderOnchainProofSymbol>(['ETH', ...selected]));
    if (!orderId) {
      if (!onSaveDraft) { toast.error('当前窗口不能暂存，请刷新后重试'); return; }
      autoSelectedFor.current = normalizedKey;
      onSaveDraft({ addresses, address: addresses[0], tokens });
      setCommitted(addresses);
      toast.success('配置已暂存，保存订单后自动关联');
      return;
    }
    setSaving(true);
    try {
      autoSelectedFor.current = normalizedKey;
      const saved = await saveMutation.mutateAsync({ ledgerId, orderId, segmentId, addresses, tokens });
      setSelected(saved.tokens);
      setCommitted(addresses);
      utils.ledger.funderGetOnchainProof.invalidate({ ledgerId, orderId, segmentId });
      void utils.ledger.funderGetAssetOrders.invalidate({ ledgerId });
      toast.success('链上钱包已保存');
    } catch (error: any) {
      toast.error(error?.message || '保存失败，请重试');
    } finally { setSaving(false); }
  }

  const anyBalance = DISPLAY_ORDER.some((symbol) => symbol !== 'ETH' && isPositive(symbolTotal(reads, symbol).total ?? '0'));
  const priceMap = prices.data?.prices ?? {};
  return (
    <section className="my-4 space-y-3 rounded-xl border border-sky-100 bg-sky-50/50 p-4" aria-label="链上钱包工作区">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-sky-900"><ShieldCheck size={16} /> 链上钱包</h3>
      <p className="text-[11px] leading-5 text-gray-500">可添加多个公开钱包地址（最多 {FUNDER_ONCHAIN_PROOF_MAX_ADDRESSES} 个），自动读取以太坊主网和 BSC 上的余额并合计。无需客户连接钱包、签名或私钥；请向客户核实地址归属。</p>
      <div className="space-y-2">
        {draftAddresses.map((value, index) => {
          const valid = !value.trim() || Boolean(normalizeFunderOnchainProofAddress(value.trim()));
          return (
            <div key={index} className="flex items-center gap-2">
              <label className="min-w-0 flex-1 space-y-1">
                <span className="sr-only">钱包地址 {index + 1}</span>
                <input value={value} onChange={(event) => setDraftAddresses((previous) => previous.map((item, i) => i === index ? event.target.value.trim() : item))}
                  placeholder={`钱包地址 ${index + 1}（0x 开头的 40 位地址）`} autoComplete="off" spellCheck={false} maxLength={42}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 font-mono text-xs text-gray-800 outline-none focus:border-sky-500 ${valid ? 'border-sky-200' : 'border-red-300'}`} />
              </label>
              <button type="button" disabled={draftAddresses.length <= 1} onClick={() => setDraftAddresses((previous) => previous.filter((_, i) => i !== index))}
                className="shrink-0 rounded-md border border-sky-200 bg-white p-2 text-gray-500 disabled:opacity-40" aria-label={`删除地址 ${index + 1}`}><Trash2 size={14} /></button>
            </div>
          );
        })}
        <button type="button" disabled={draftAddresses.length >= FUNDER_ONCHAIN_PROOF_MAX_ADDRESSES}
          onClick={() => setDraftAddresses((previous) => [...previous, ''])}
          className="flex w-full items-center justify-center gap-1 rounded-lg border border-dashed border-sky-300 bg-white/70 px-3 py-2 text-[11px] text-sky-700 disabled:opacity-40"><Plus size={13} /> 添加钱包地址</button>
      </div>
      {draftAddresses.some((value) => value.trim() && !normalizeFunderOnchainProofAddress(value.trim())) && <p className="text-[11px] text-red-500">请输入完整有效的 42 位以太坊地址</p>}
      {canSave && (
        <>
          <div className="flex items-center justify-end gap-2 border-b border-sky-100 pb-2">
            <button type="button" onClick={refetch} disabled={isFetching}
              className="flex shrink-0 items-center gap-1 rounded-md border border-sky-200 bg-white px-2 py-1 text-[10px] text-sky-700 disabled:opacity-50">
              <RefreshCw size={11} className={isFetching ? 'animate-spin' : ''} /> 刷新
            </button>
          </div>
          {isLoading ? (
            <p className="py-2 text-xs text-gray-500">正在读取两链余额和支持币种…</p>
          ) : (
            <>
              <div className="space-y-1">
                <div className="mb-1 flex justify-between gap-2 text-[10px] text-gray-500"><span>勾选要在订单左侧展示的币种</span><span>全部地址合计</span></div>
                {DISPLAY_ORDER.filter((symbol) => symbol !== 'ETH').map((symbol) => {
                  const { total, tags } = symbolTotal(reads, symbol);
                  const checked = selected.includes(symbol);
                  return (
                    <label key={symbol} className={`flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 ${checked ? 'border-sky-200 bg-white' : 'border-transparent bg-white/60'}`}>
                      <span className="flex min-w-0 items-center gap-2">
                        <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${checked ? 'border-sky-500 bg-sky-600 text-white' : 'border-gray-300 bg-white'}`}>{checked && <Check size={11} />}</span>
                        <input type="checkbox" className="sr-only" checked={checked} onChange={() => setSelected((previous) => checked ? previous.filter((item) => item !== symbol) : [...previous, symbol])} />
                        <TokenIcon symbol={symbol} /><span className="text-xs font-semibold text-gray-700">{symbol}</span>
                        <ChainTags networks={tags} />
                      </span>
                      <span className={`min-w-0 truncate text-right font-mono text-xs tabular-nums ${total === null ? 'text-gray-400' : 'font-semibold text-gray-800'}`}>{total === null ? '暂未获取' : formatBalance(total)}</span>
                    </label>
                  );
                })}
              </div>
              {hasError && <p className="text-[11px] text-amber-700">部分链读取失败，仍可保存配置；失败不会计为 0，请点击刷新重试。</p>}
              <p className="text-[10px] leading-4 text-gray-500">{anyBalance ? '已默认勾选有余额的币种，可手动调整。' : '当前全部地址暂无其他币种余额，可手动勾选。'}行情价格：{Object.keys(priceMap).length ? '已读取' : '暂未获取'}。</p>
            </>
          )}
        </>
      )}
      <div className="space-y-2 border-t border-sky-100 pt-3">
        <p className="text-[10px] leading-4 text-gray-500">主网支持 ETH / USDT / USDC / WBTC / LINK；BSC 固定增加 BNB、ETH(BEP-20)、USDT、USDC、WBTC。余额只代表链上实际数量，不代表冻结、共享担保或计息金额。</p>
        {draftSaved && <p className="rounded-lg bg-sky-100/70 px-3 py-2 text-[11px] text-sky-800" role="status">配置已暂存，保存下方订单后自动正式关联。</p>}
        <button type="button" disabled={!canSave || saving || saveMutation.isPending} onClick={() => void saveProof()}
          className="flex w-full items-center justify-center gap-2 rounded-lg !bg-sky-600 px-3 py-2.5 text-sm font-semibold !text-white transition-colors hover:!bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50">
          {saving ? '保存中…' : orderId ? '保存链上钱包' : draftSaved ? '更新暂存配置' : '暂存链上钱包'}
        </button>
        {!orderId && <p className="text-center text-[10px] text-gray-500">先暂存地址和展示币种；点击下方保存订单后，自动关联正式配置。</p>}
      </div>
    </section>
  );
}
