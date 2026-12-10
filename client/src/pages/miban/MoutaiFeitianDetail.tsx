import { useMibanProductCatalog } from "./useMibanProductCatalog";
import { useLocation } from 'wouter';
import { useAuth } from '@/_core/hooks/useAuth';
import { trpc } from '@/lib/trpc';
import MoutaiDetailView from '@/components/MoutaiDetailView';
import MoutaiWalletPayment from './MoutaiWalletPayment';
import { isMibanCategoryPreview } from './useMibanLimitedCollections';
import { MibanProductActivityBadge } from './MibanEthActivityBadge';
import { MibanFavoriteButton } from './MibanFavoriteButton';
import { MOUTAI_HERO } from '@/lib/moutai';

/** Draft product review only. The native page uses the existing tRPC auth.me
 * identity. No query-string role, mock identity, cart mutation or order write. */
export default function MoutaiFeitianDetail() {
  const [, setLocation] = useLocation();
  const catalog = useMibanProductCatalog();
  const { user, loading, refresh } = useAuth();
  const isAdmin = !!user && (['super_admin', 'admin', 'parent'].includes(user.role) || (user as any).mibanRole === 'parent');
  const categoryPreview = isMibanCategoryPreview();
  const cryptoPrices = trpc.getCryptoPrices.useQuery(undefined, {
    enabled: isAdmin,
    refetchInterval: 30_000,
    staleTime: 30_000,
  });
  const rawRate = Number(cryptoPrices.data?.usdtCnyRate ?? 0);
  const usdtCnyRate = !cryptoPrices.isError && cryptoPrices.data?.usdtCnyFx?.stale === false && Number.isFinite(rawRate) && rawRate > 0 ? rawRate : null;
  const fxAsOf = cryptoPrices.data?.usdtCnyFx && typeof cryptoPrices.data.usdtCnyFx === 'object'
    ? ((cryptoPrices.data.usdtCnyFx as { asOf?: string | null }).asOf ?? null)
    : null;
  if (!loading && !isAdmin && !categoryPreview) {
    return <div className="mx-auto min-h-screen max-w-[480px] bg-[#F4EBDD] px-6 py-10 text-center text-sm text-[#7A6B5A]">
      <p>当前账号暂无法访问该商品。</p>
      <button type="button" onClick={() => setLocation('/p/proj_hzxm2t/limited')} className="mt-5 rounded-[8px] bg-[#9E2528] px-5 py-2.5 text-white">返回精选商品</button>
    </div>;
  }
  return <MoutaiDetailView
    product={catalog.getProduct("moutai-feitian")}
    catalogReady={catalog.ready}
    catalogRevision={catalog.paymentRevision}
    identity={user && isAdmin ? { verified: true, name: user.name || user.username || '管理员', role: user.role, mibanRole: (user as any).mibanRole, mode: 'readonly-admin-preview' } : null}
    identityLoading={loading}
    preview={categoryPreview}
    onRetryIdentity={() => { void refresh(); }}
    onBack={() => setLocation('/p/proj_hzxm2t/limited')}
    usdtCnyRate={usdtCnyRate}
    fxAsOf={fxAsOf}
    renderPayment={(total) => <MoutaiWalletPayment totalCny={total} />}
    heroBadge={
      <>
        <MibanFavoriteButton
          productKey="moutai-feitian"
          productName="飞天茅台"
          productImage={MOUTAI_HERO}
          productUrl="/p/proj_hzxm2t/limited/moutai-feitian"
          size={18}
          className="absolute right-3 top-3 z-40 h-9 w-9"
        />
        <MibanProductActivityBadge
          productKey="moutai-feitian"
          imageUrl={MOUTAI_HERO}
          size={104}
          reservedCorners={["top-right"]}
        />
      </>
    }
  />;
}
