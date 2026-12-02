import { useRef } from 'react';
import { useQuery, type QueryKey } from '@tanstack/react-query';
import { portfolioMarket } from '@shared/portfolio-instruments';

export type LedgerReadIdentity = {
  ledgerId: number;
  userId: number;
  targetUserId: number;
  viewAsUserId: number | null;
};
export const LEDGER_READ_GC_MS = 5 * 60_000;
export function ledgerReadIdentityKey(identity: LedgerReadIdentity): string {
  return JSON.stringify([identity.ledgerId, identity.userId, identity.targetUserId, identity.viewAsUserId]);
}
// Keep the procedure prefix: existing tRPC partial invalidation still reaches these keys.
export function ledgerIdentityQueryKey(key: QueryKey, identity: LedgerReadIdentity): QueryKey {
  return [...key, 'ledger-read-identity', ledgerReadIdentityKey(identity)];
}
export function isLedgerAccessError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const value = error as { data?: { code?: string }; message?: string };
  return ['FORBIDDEN', 'UNAUTHORIZED'].includes(value.data?.code ?? '')
    || /视角已切换|尚未对您开放|无权|无权限|没有权限|权限不足|未登录/.test(value.message ?? '');
}
export async function readForLedgerIdentity<T>(identity: string, currentIdentity: () => string, signal: AbortSignal, read: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const assertCurrent = () => {
    if (signal.aborted || identity !== currentIdentity()) throw new Error('账本视角已切换');
  };
  assertCurrent();
  const data = await read(signal);
  assertCurrent(); // An old in-flight response must not become a verified new-scope value.
  return data;
}
export function useLedgerIdentityQuery<T>({ identity, queryKey, read, enabled = true, staleTime = 15_000 }: {
  identity: LedgerReadIdentity;
  queryKey: QueryKey;
  read: (signal: AbortSignal) => Promise<T>;
  enabled?: boolean;
  staleTime?: number;
}) {
  const scope = ledgerReadIdentityKey(identity);
  const current = useRef(scope);
  current.current = scope;
  const query = useQuery({
    queryKey: ledgerIdentityQueryKey(queryKey, identity),
    queryFn: ({ signal }) => readForLedgerIdentity(scope, () => current.current, signal, read),
    enabled: enabled && identity.ledgerId > 0 && identity.userId > 0 && identity.targetUserId > 0,
    staleTime,
    gcTime: LEDGER_READ_GC_MS,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
    // No keepPreviousData: a new ledger/user/target must start unknown.
    placeholderData: undefined,
    retry: (count, error) => !isLedgerAccessError(error) && count < 1,
  });
  // Network refresh failures retain verified same-key data. Permission failures do not.
  return { ...query, data: isLedgerAccessError(query.error) ? undefined : query.data };
}

export function stockPortfolioRefreshInterval(query: { state: { data?: unknown; error?: unknown; dataUpdateCount?: number } }, counted: boolean, idle: number | false): number | false {
  if (isLedgerAccessError(query.state.error)) return false;
  const data = query.state.data as any;
  const positions = data?.positions ?? [];
  if (positions.some((row: any) => portfolioMarket(row.symbol) === 'CRYPTO')) return 10_000;
  if (counted && (!data || positions.some((row: any) => row.hasPrice === false)
    || data.summary?.marketValue === null || data.summary?.floatingPnl === null)) {
    // Successful unknown-price responses are not errors; retry with a bounded backoff,
    // rather than launching the full live valuation again every five seconds forever.
    return Math.min(60_000, 15_000 * 2 ** Math.min(2, Math.max(0, (query.state.dataUpdateCount ?? 1) - 1)));
  }
  return counted ? 60_000 : idle;
}

/** Small independent reads cannot be held behind a realtime valuation or long history batch. */
export function isLedger37EntryRead(path: string, input: unknown): boolean {
  if (path === 'auth.me') return true;
  const ledgerId = (input as { ledgerId?: number } | undefined)?.ledgerId;
  return ledgerId === 37 && [
    'ledger.getById', 'ledger.getMembers', 'ledger.getLedger37PresentationContext',
    'ledger.getCategories', 'ledger.getMyInitialBalances', 'ledger.getMyStockTagOverview',
    'ledger.getStockTagCalendar', 'ledger.getMyOrdinaryTagReturnValuations',
    'getDividendSummary', 'ledger.getLedger37MarginActor',
  ].includes(path);
}
