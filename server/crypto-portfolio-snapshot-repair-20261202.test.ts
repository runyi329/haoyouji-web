import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CRYPTO_PORTFOLIO_POLICY_VERSION } from '../shared/crypto-portfolio-policy';
import { parsePortfolioInstrument } from '../shared/portfolio-instruments';
import { isStockMarketSession, previousStockMarketSession } from '../shared/stock-market-session';
import { readCryptoPublishedAnchorEvidence, readCryptoPublishedPauseQuotes } from './crypto-portfolio-published-anchor';
import { buildCryptoPortfolioDailyPayload, cryptoPortfolioStockAnchor, isCryptoCalendarFxValid,
  cryptoPortfolioPublicationFailure,
  pendingCryptoCalendarSnapshot, type CryptoPortfolioDailyPayload } from './shared/crypto-portfolio-calendar';

// Explicit local artifact only. This suite never imports the publisher, DB, routers,
// scheduler, quote services or application entrypoint, and makes no network request.
// Real evidence tests are opt-in, so no private fixture path or monetary data ships.
const artifact = process.env.R1_SNAPSHOT_READONLY_ARTIFACT;
const evidence = artifact ? JSON.parse(readFileSync(artifact, 'utf8')) : null;
const originals: CryptoPortfolioDailyPayload[] = evidence?.cryptoSnapshots.map((row: { payload: unknown }) =>
  typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload) ?? [];
const now = new Date('2026-12-02T03:30:04.811Z');
function freezeDeep<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freezeDeep); Object.freeze(value);
  }
  return value;
}
const source = () => originals.find(p => p.snapshotDate === '2026-11-29')!;
function pauses(p: CryptoPortfolioDailyPayload) {
  const h = p.historyEvidence!, dates = cryptoPortfolioStockAnchor(p.snapshotDate)!;
  return [...h.participations, ...h.observations].flatMap(item => {
    const symbol = h.lots.find(l => l.id === item.lotId)?.symbol;
    const market = parsePortfolioInstrument(symbol)?.market;
    if (!symbol || !market || !item.pauseDate || item.pauseDate >= dates[market]) return [];
    const priceDate = market === 'CRYPTO' || isStockMarketSession(item.pauseDate, market)
      ? item.pauseDate : previousStockMarketSession(item.pauseDate, market);
    return priceDate ? [{ symbol, priceDate }] : [];
  });
}

describe('20261202 snapshot boundary regression, pure and no I/O', () => {
  it.each(['2026-11-30', '2026-12-01'])('unpublished %s stays unknown, empty missing list does not prove complete evidence', date => {
    expect(pendingCryptoCalendarSnapshot(date)).toMatchObject({ ready: false, priced: false,
      totalPnl: null, dailyPnl: null, missingSymbols: [], dailyPnlReason: 'unpublished_daily_snapshot' });
    expect(cryptoPortfolioStockAnchor(date)?.A).toBe(date);
  });
});

describe('20261202 pure all-scope publication failure classification', () => {
  // Gate-only fixtures, deliberately not price evidence or publishable economics.
  const snapshot = (ready: boolean, reason = 'missing_historical_fx', missingSymbols: string[] = []) => ({
    ...pendingCryptoCalendarSnapshot('2026-12-01', reason), ready, missingSymbols,
  });
  const payload = () => ({ total: { ...snapshot(true), scope: 'tag-total' }, members: {}, observations: {} }) as CryptoPortfolioDailyPayload;
  it('complete totals need not have dailyPnlReady; unknown daily difference is not a zero or publication failure', () => {
    const p = payload(); p.members['1'] = snapshot(true, 'missing_reliable_previous_baseline');
    p.observations['2'] = snapshot(true, 'missing_reliable_previous_baseline');
    expect(cryptoPortfolioPublicationFailure(p)).toBeNull();
    expect(p.members['1']).toMatchObject({ dailyPnlReady: false, dailyPnl: null });
  });
  it.each(['members', 'observations'] as const)('an unready %s scope blocks the whole publication even when total ready', scope => {
    const p = payload(); p[scope]['1'] = snapshot(false, 'missing_verified_close', ['CRYPTO:UNI-USDT']);
    const bytes = JSON.stringify(p); freezeDeep(p);
    expect(cryptoPortfolioPublicationFailure(p)).toEqual({ reason: 'missing_verified_close', missingSymbols: ['CRYPTO:UNI-USDT'] });
    expect(JSON.stringify(p)).toBe(bytes);
  });
  it.each(['missing_downside_sale_evidence', 'missing_downside_member_baseline', 'missing_downside_historical_baseline', 'missing_historical_fx'])(
    'retains precise %s rather than conflating a rule baseline failure with FX', reason => {
      const p = payload(); p.members['1'] = snapshot(false, reason);
      expect(cryptoPortfolioPublicationFailure(p)).toEqual({ reason, missingSymbols: [] });
    });
  it('retains prior priority: quote symbols, sale evidence, member baseline, then rule baseline/FX', () => {
    const p = payload(); p.members['1'] = snapshot(false, 'missing_downside_member_baseline');
    p.members['2'] = snapshot(false, 'missing_downside_sale_evidence');
    p.observations['3'] = snapshot(false, 'missing_downside_historical_baseline');
    expect(cryptoPortfolioPublicationFailure(p)?.reason).toBe('missing_downside_sale_evidence');
    p.observations['4'] = snapshot(false, 'missing_verified_close', ['AAPL', 'AAPL']);
    expect(cryptoPortfolioPublicationFailure(p)).toEqual({ reason: 'missing_verified_close', missingSymbols: ['AAPL'] });
  });
});

describe.skipIf(!artifact)('20261202 opt-in parent READ ONLY artifact replay, not complete target-day dry-run', () => {
  it('confirms 27/28/29 are immutable published rows, not 30/1, and preserves input bytes', () => {
    expect(evidence).toMatchObject({ ledgerId: 37, categoryId: 90250, businessRowsWritten: 0 });
    expect(originals.map(p => p.snapshotDate)).toEqual(['2026-11-27', '2026-11-28', '2026-11-29']);
    const before = JSON.stringify(originals); freezeDeep(originals);
    for (const p of originals) {
      expect(p.policyVersion).toBe(CRYPTO_PORTFOLIO_POLICY_VERSION);
      expect(p.total.ready).toBe(true);
      expect(Object.values(p.members).every(s => s.ready)).toBe(true);
      expect(Object.values(p.observations).every(s => s.ready)).toBe(true);
      expect(p.historyEvidence).toBeDefined();
    }
    expect(JSON.stringify(originals)).toBe(before);
  });
  it('11/27 supplies validated stock and real USD A-anchor evidence, with no crypto copied', () => {
    const p = originals[0], before = JSON.stringify(p);
    const out = readCryptoPublishedAnchorEvidence([{ payload: freezeDeep(p) }],
      { ledgerId: 37, categoryId: 90250, anchor: '2026-11-27' }, now.getTime());
    expect(out.usdCnyClose?.snapshotDate).toBe('2026-11-27');
    expect(out.usdCnyClose?.usdCnyRate).toBe(p.fx.usd?.usdCnyRate);
    expect(out.stockQuotes.length).toBeGreaterThan(0);
    expect(out.stockQuotes.every(q => parsePortfolioInstrument(q.symbol)?.market !== 'CRYPTO')).toBe(true);
    expect(JSON.stringify(p)).toBe(before);
  });
  it('11/29 contains exact sealed pause proofs for every requested symbol/date; no target-day price leaks', () => {
    const p = freezeDeep(source()), requests = pauses(p), before = JSON.stringify(p);
    const out = readCryptoPublishedPauseQuotes([{ payload: p }],
      { ledgerId: 37, categoryId: 90250, anchor: p.snapshotDate }, requests, now.getTime());
    const requested = new Set(requests.map(q => `${q.symbol}:${q.priceDate}`));
    expect(out.length).toBeGreaterThan(0);
    expect(new Set(out.map(q => `${q.symbol}:${q.priceDate}`))).toEqual(requested);
    expect(out.every(q => q.priceDate <= '2026-11-29')).toBe(true);
    expect(JSON.stringify(p)).toBe(before);
  });
  it.each(['2026-11-30', '2026-12-01'])('old economic history plus archived quotes cannot fabricate ready %s; no latest29 daily bridge', date => {
    const p = freezeDeep(source()), h = p.historyEvidence!, before = JSON.stringify(originals);
    // Diagnostic rehearsal only: 11/29 history is NOT proven complete for 30/1.
    // Missing downside rules/epochs prevent exact monetary replay, so never compare
    // ready amounts or permit publication on the strength of this partial artifact.
    const payload = buildCryptoPortfolioDailyPayload({ categoryId: 90250, snapshotDate: date,
      activationDate: p.activationDate, persistedActivation: { ledgerId: 37, categoryId: 90250,
        policyVersion: p.policyVersion, activationDate: p.activationDate, snapshotDate: p.snapshotDate },
      now, ...h, quotes: p.quotes, usdFx: p.fx.usd, usdtFx: p.fx.usdt,
      previous: date === '2026-11-30' ? p : null });
    expect(payload.total).toMatchObject({ ready: false, priced: false, totalPnl: null, dailyPnl: null });
    expect(payload.total.missingSymbols.length).toBeGreaterThan(0);
    expect(isCryptoCalendarFxValid(p.fx.usd, date, 'USD/CNY', now.getTime())).toBe(false);
    expect(isCryptoCalendarFxValid(p.fx.usdt, date, 'USDT/CNY', now.getTime())).toBe(false);
    expect(JSON.stringify(originals)).toBe(before);
    expect(cryptoPortfolioPublicationFailure(payload)?.reason).toBe('missing_verified_close');
    console.info(JSON.stringify({ diagnostic: 'partial_archived_evidence_only_not_publication_failure_reason',
      snapshotDate: date, missingSymbols: payload.total.missingSymbols, archivedUsdAccepted: false,
      archivedUsdtAccepted: false, previousNaturalDayPresent: date === '2026-11-30',
      economicHistoryAsOf: '2026-11-29', completeDryRun: false }));
  });
});
