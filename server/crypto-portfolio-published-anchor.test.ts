import { describe, expect, it, vi } from 'vitest';
import { CRYPTO_PORTFOLIO_POLICY_VERSION } from '../shared/crypto-portfolio-policy';
import { getOvernightUsSessionDate } from '../shared/stock-market-session';
import { USDT_USD_PARITY_POLICY, USDT_USD_PARITY_SOURCE } from '../shared/usdt-usd-parity-policy';
import { readCryptoPublishedAnchorEvidence, readCryptoPublishedPauseQuotes } from './crypto-portfolio-published-anchor';
import {
  buildCryptoPortfolioDailyPayload, cryptoPortfolioStockAnchor, isCryptoCalendarFxValid,
  type CryptoCalendarFx, type CryptoCalendarQuote, type CryptoPortfolioDailyPayload,
} from './shared/crypto-portfolio-calendar';
import type { StockUsdCnyClosePoint } from './stock-usd-cny-rate';

// Only synthetic fixtures and actual pure builders/validators. No DB, HTTP, service,
// scanner, publication entrypoint, or UI mocks are imported or invoked in this suite.
const anchor = '2026-11-27';
const scope = { ledgerId: 37, categoryId: 90250, anchor };
const publishedAt = `${anchor}T16:00:00+08:00`;
const now = Date.parse('2026-11-29T22:00:00+08:00');
const empty = { usdCnyClose: null, stockQuotes: [] };
const cryptoSymbol = 'CRYPTO:UNI-USDT';

function usd(): StockUsdCnyClosePoint {
  return { snapshotDate: anchor, pair: 'USD/CNY', usdCnyRate: 6.6704,
    source: 'sina_usdcny', asOf: `${anchor}T15:04:01+08:00`, lockedAt: `${anchor}T15:05:00+08:00` };
}
function usdt(): CryptoCalendarFx {
  return { snapshotDate: anchor, pair: 'USDT/CNY', usdtCnyRate: 6.6704,
    conversionPolicy: USDT_USD_PARITY_POLICY, source: `${USDT_USD_PARITY_SOURCE}_x_sina_usdcny`,
    asOf: `${anchor}T15:04:01+08:00`, lockedAt: `${anchor}T15:05:00+08:00`,
    carried: false, forexSnapshotDate: anchor, usdCnyRate: 6.6704,
    usdCnyAsOf: `${anchor}T15:04:01+08:00`, usdCnySource: 'sina_usdcny',
    usdtUsdRate: 1, usdtUsdAsOf: `${anchor}T15:05:00+08:00`, usdtUsdSource: USDT_USD_PARITY_SOURCE,
    observedAt: `${anchor}T15:05:03+08:00` };
}
function aQuote(): CryptoCalendarQuote {
  return { symbol: '600519.SH', price: 1510.5, currency: 'CNY', priceDate: anchor,
    source: 'unified_close_sina', updatedAt: `${anchor}T15:05:03+08:00` };
}
function usQuote(): CryptoCalendarQuote {
  return { symbol: 'AAPL', price: 275.5, currency: 'USD', priceDate: '2026-11-25',
    source: 'unified_close_yahoo', updatedAt: '2026-11-26T05:00:00+08:00' };
}
function cryptoQuote(): CryptoCalendarQuote {
  return { symbol: cryptoSymbol, price: 4.3, currency: 'USDT', priceDate: anchor,
    source: 'crypto_close_gate_1505', updatedAt: `${anchor}T15:05:03+08:00`, cutoffAt: `${anchor}T15:05:00+08:00` };
}
function payload(cryptoOnly = false): CryptoPortfolioDailyPayload {
  return buildCryptoPortfolioDailyPayload({
    categoryId: scope.categoryId, snapshotDate: anchor, activationDate: '2026-11-21',
    now: new Date(publishedAt),
    lots: [
      { id: 29, symbol: cryptoSymbol, initialQuantity: 1561.47, unitCost: 4.238, openingFee: 6.61750986,
        openedDate: '2026-11-21', actualTradedAt: '2026-11-21T12:08:00+08:00', registeredAt: '2026-11-21T12:09:00+08:00' },
      ...cryptoOnly ? [] : [
        { id: 1, symbol: 'AAPL', initialQuantity: 1, unitCost: 270, openingFee: null, openedDate: '2026-11-20' },
        { id: 2, symbol: '600519.SH', initialQuantity: 10, unitCost: 1500, openingFee: null, openedDate: '2026-11-20' },
      ],
    ],
    sales: [], participations: [], closures: [], observations: [],
    quotes: cryptoOnly ? [cryptoQuote()] : [usQuote(), aQuote(), cryptoQuote()],
    usdFx: cryptoOnly ? null : usd(), usdtFx: usdt(),
  });
}
function row(p: unknown = payload()): Record<string, unknown> {
  return { ledger_id: 37, category_id: scope.categoryId, snapshot_date: anchor,
    policy_version: CRYPTO_PORTFOLIO_POLICY_VERSION, payload: p };
}
function read(p: unknown): ReturnType<typeof readCryptoPublishedAnchorEvidence> {
  return readCryptoPublishedAnchorEvidence([{ ...row(), payload: p }], scope, now);
}
function freezeDeep<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    for (const nested of Object.values(value)) freezeDeep(nested);
    Object.freeze(value);
  }
  return value;
}

describe('published crypto A-anchor evidence: pure 11/27 → 11/28/29 reuse', () => {
  it.each(['2026-11-28', '2026-11-29'])('reuses real 11/27 USD and Thanksgiving US11/25 for %s, never its crypto price', date => {
    const p = payload();
    expect(p.total.ready).toBe(true);
    expect(p.historyEvidence).toBeUndefined(); // Legitimate immutable legacy payload.
    expect(getOvernightUsSessionDate(anchor)).toBe('2026-11-25');
    expect(cryptoPortfolioStockAnchor(date)).toEqual({ A: anchor, US: '2026-11-25', CRYPTO: date });
    const evidence = readCryptoPublishedAnchorEvidence([row(JSON.stringify(p))], scope, Date.parse(`${date}T16:00:00+08:00`));
    expect(evidence.usdCnyClose).toEqual({ ...usd(), asOf: `${anchor}T07:04:01.000Z`, lockedAt: `${anchor}T07:05:00.000Z` });
    expect(evidence.stockQuotes).toEqual([usQuote(), aQuote()]);
    expect(evidence.stockQuotes.some(q => q.symbol === cryptoSymbol)).toBe(false);
    expect(p.quotes).toContainEqual(cryptoQuote());
  });

  it.each([false, true])('accepts payload-only SELECT with JSON string=%s, validates real payload fields', stringify => {
    const p = payload();
    expect(readCryptoPublishedAnchorEvidence([{ payload: stringify ? JSON.stringify(p) : p }], scope, now)).toEqual(read(p));
  });
  it('accepts actual numeric-string SELECT ids and does not require historyEvidence', () => {
    const p = payload();
    expect(readCryptoPublishedAnchorEvidence([{ ...row(p), ledger_id: '37', category_id: '90250' }], scope, now)).toEqual(read(p));
  });
  it('crypto-only payload supplies the verified real USD leg, without requiring an fx.usd field', () => {
    const p = payload(true);
    expect(p.total.ready).toBe(true);
    expect(p.fx.usd).toBeNull();
    expect(isCryptoCalendarFxValid(p.fx.usdt, anchor, 'USDT/CNY', now)).toBe(true);
    const evidence = read(p);
    expect(evidence.stockQuotes).toEqual([]);
    expect(evidence.usdCnyClose).toEqual({ ...usd(), asOf: `${anchor}T07:04:01.000Z`, lockedAt: `${anchor}T07:05:00.000Z` });
    delete (p.fx as Partial<typeof p.fx>).usd;
    expect(read(p)).toEqual(evidence);
  });
  it('prefers valid fx.usd over a different valid composite USD leg', () => {
    const p = payload();
    p.fx.usd = { ...usd(), usdCnyRate: 6.8, source: 'yahoo_usdcny_5m' };
    expect(read(p).usdCnyClose).toMatchObject({ usdCnyRate: 6.8, source: 'yahoo_usdcny_5m' });
  });
  it.each([null, {}, { ...usd(), pair: 'USDT/CNY' }, { ...usd(), source: 'invented' }, { ...usd(), usdCnyRate: 0 }])(
    'invalid USD %j may fall back to the independent valid USDT forex leg, without relabelling USD', bad => {
      const p = payload();
      (p.fx as unknown as Record<string, unknown>).usd = bad;
      expect(read(p).usdCnyClose).toMatchObject({ pair: 'USD/CNY', usdCnyRate: 6.6704, source: 'sina_usdcny' });
    },
  );
  it('extracts a valid legacy market bridge USD rate, NOT its USDT/CNY or USDT/USD rate', () => {
    const p = payload(true), bridge = p.fx.usdt!;
    delete bridge.conversionPolicy;
    bridge.usdtUsdRate = 1.002;
    bridge.usdtUsdSource = 'coinbase_usdt_usd_spot_close_1505';
    bridge.usdtUsdAsOf = `${anchor}T15:04:50+08:00`;
    bridge.source = 'coinbase_usdt_usd_spot_close_1505_x_sina_usdcny';
    bridge.usdtCnyRate = bridge.usdCnyRate! * bridge.usdtUsdRate;
    expect(isCryptoCalendarFxValid(bridge, anchor, 'USDT/CNY', now)).toBe(true);
    const point = read(p).usdCnyClose!;
    expect(point.usdCnyRate).toBe(bridge.usdCnyRate);
    expect(point.usdCnyRate).not.toBe(bridge.usdtCnyRate);
    expect(point.usdCnyRate).not.toBe(bridge.usdtUsdRate);
    expect(point.source).toBe(bridge.usdCnySource);
    expect(point.source).not.toBe(bridge.source);
    expect(Date.parse(point.asOf)).toBe(Date.parse(bridge.usdCnyAsOf!));
    expect(Date.parse(point.lockedAt)).toBe(Date.parse(bridge.lockedAt));
  });
  it('accepts legitimate zero confirmed total but never manufactures price/FX evidence from it', () => {
    const p = payload();
    p.total.totalPnl = 0;
    expect(read(p).stockQuotes).toHaveLength(2);
    p.fx = { usd: null, usdt: null }; p.quotes = [];
    expect(read(p)).toEqual(empty);
  });
  it('uses Date.now default and allows exactly-published timestamps', () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(Date.parse(publishedAt));
    try {
      const p = payload(); p.quotes[1].updatedAt = publishedAt;
      expect(readCryptoPublishedAnchorEvidence([row(p)], scope)).toEqual(read(p));
    } finally { spy.mockRestore(); }
  });
});

describe('publication row and payload fail-closed guards', () => {
  it.each([
    ['empty', []], ['null row', [null]], ['primitive row', [3]], ['array row', [[]]],
    ['duplicate identical', [row(), row()]],
    ['duplicate conflicting', [row(), { ...row(), category_id: 90251 }]],
    ['duplicate bad plus good', [null, row()]],
  ])('%s row set yields no evidence', (_name, rows) => {
    expect(readCryptoPublishedAnchorEvidence(rows as readonly unknown[], scope, now)).toEqual(empty);
  });
  it.each([
    ['ledger', { ledger_id: 38 }], ['category', { category_id: 90251 }],
    ['date', { snapshot_date: '2026-11-28' }], ['policy', { policy_version: 'old' }],
    ['missing policy value', { policy_version: undefined }], ['null ledger', { ledger_id: null }],
    ['boolean ledger', { ledger_id: true }], ['object category', { category_id: { valueOf: (): number => 90250 } }],
    ['null date', { snapshot_date: null }], ['null policy', { policy_version: null }],
  ])('returned row metadata %s is validated even with a valid payload', (_name, patch) => {
    expect(readCryptoPublishedAnchorEvidence([{ ...row(), ...patch }], scope, now)).toEqual(empty);
  });
  it.each([
    ['ledger', { ledgerId: 38 }], ['ledger string', { ledgerId: '37' }], ['missing ledger', { ledgerId: undefined }],
    ['category', { categoryId: 90251 }], ['category string', { categoryId: '90250' }], ['missing category', { categoryId: undefined }],
    ['date', { snapshotDate: '2026-11-28' }], ['missing date', { snapshotDate: undefined }],
    ['policy', { policyVersion: 'old' }], ['missing policy', { policyVersion: undefined }],
    ['activation missing', { activationDate: undefined }], ['activation impossible', { activationDate: '2026-02-30' }],
    ['activation future', { activationDate: '2026-11-28' }], ['activation malformed', { activationDate: '11/21/2026' }],
  ])('payload-only SELECT rejects payload %s without substituting request scope', (_name, patch) => {
    expect(readCryptoPublishedAnchorEvidence([{ payload: { ...payload(), ...patch } }], scope, now)).toEqual(empty);
    expect(read({ ...payload(), ...patch })).toEqual(empty);
  });
  it.each([undefined, null, 'broken JSON', '{"ledgerId":37,', 'null', '[]', '{}', 'true', '7', 3, [], false])(
    'malformed/missing payload %j does not throw or return evidence', bad => {
      expect(() => read(bad)).not.toThrow();
      expect(read(bad)).toEqual(empty);
    },
  );
  it.each([undefined, null, {}, { ready: false, totalPnl: 1 }, { ready: 'true', totalPnl: 1 },
    { ready: true, totalPnl: null }, { ready: true }, { ready: true, totalPnl: NaN },
    { ready: true, totalPnl: Infinity }, { ready: true, totalPnl: '1' }])('unready/non-finite total %j rejects publication', total => {
    expect(read({ ...payload(), total })).toEqual(empty);
  });
  it.each([{ priced: false }, { status: 'pending' }, { status: 'missing' }, { status: 'pending_verification' }])(
    'explicit pending/unpriced total %j rejects evidence even when ready is accidentally true', patch => {
      const p = payload();
      expect(p.total.ready).toBe(true);
      expect(read({ ...p, total: { ...p.total, ...patch } })).toEqual(empty);
    },
  );
  it.each(['marketValue', 'costValue', 'floatingPnl', 'realizedPnl'])('non-finite %s rejects a purported ready monetary total', key => {
    const p = payload();
    (p.total as unknown as Record<string, unknown>)[key] = Infinity;
    expect(read(p)).toEqual(empty);
  });
  it.each([undefined, null, '', 'not a time', 1795766400000, '2026-02-30T16:00:00+08:00',
    '2026-11-27T16:99:00+08:00', '2026-11-27T16:00:00', '2026-11-27T15:04:59+08:00',
    '2026-11-29T22:00:01+08:00', '2026-11-30T16:00:00+08:00'])('invalid/not-due/future publishedAt %j rejects all evidence', published => {
    expect(read({ ...payload(), publishedAt: published })).toEqual(empty);
  });
  it.each([
    { ...scope, ledgerId: 38 }, { ...scope, categoryId: 0 }, { ...scope, categoryId: -1 },
    { ...scope, categoryId: 90250.1 }, { ...scope, categoryId: Number.MAX_SAFE_INTEGER + 1 },
    { ...scope, anchor: '2026-11-28' }, { ...scope, anchor: '2026-11-29' },
    { ...scope, anchor: '2026-10-01' }, { ...scope, anchor: '2026-02-30' },
  ])('invalid scope %j returns empty', bad => {
    expect(readCryptoPublishedAnchorEvidence([row()], bad, now)).toEqual(empty);
  });
  it.each([NaN, Infinity, -Infinity, Date.parse(`${anchor}T15:04:59+08:00`), Date.parse(publishedAt) - 1])(
    'invalid or pre-publication now=%s rejects all evidence', bad => {
      expect(readCryptoPublishedAnchorEvidence([row()], scope, bad)).toEqual(empty);
    },
  );
});

describe('USD and composite FX evidence validation stays independent of valid stocks', () => {
  it.each([
    ['pair', { pair: 'USDT/CNY' }], ['date', { snapshotDate: '2026-11-26' }],
    ['zero', { usdCnyRate: 0 }], ['negative', { usdCnyRate: -1 }], ['infinite', { usdCnyRate: Infinity }],
    ['NaN', { usdCnyRate: NaN }], ['null', { usdCnyRate: null }], ['too large', { usdCnyRate: 100 }],
    ['boolean', { usdCnyRate: true }], ['missing source', { source: undefined }],
    ['fake source', { source: 'accounting_usdt_usd_parity_v1' }], ['composite source', { source: usdt().source }],
    ['null asOf', { asOf: null }], ['invalid asOf', { asOf: 'bad' }],
    ['old asOf', { asOf: `${anchor}T14:34:59+08:00` }], ['after cutoff asOf', { asOf: `${anchor}T15:05:01+08:00` }],
    ['future asOf', { asOf: '2026-11-30T15:04:00+08:00' }],
    ['missing lockedAt', { lockedAt: undefined }], ['invalid lockedAt', { lockedAt: 'bad' }],
    ['early lockedAt', { lockedAt: `${anchor}T15:04:59+08:00` }], ['late lockedAt', { lockedAt: `${anchor}T15:05:01+08:00` }],
    ['weekend lockedAt', { lockedAt: '2026-11-28T15:05:00+08:00' }], ['future lockedAt', { lockedAt: '2026-11-30T15:05:00+08:00' }],
  ])('invalid USD %s cannot contaminate good stocks or become fake USD evidence', (_name, patch) => {
    const p = payload();
    p.fx.usdt = null;
    (p.fx as unknown as Record<string, unknown>).usd = { ...usd(), ...patch };
    expect(read(p)).toEqual({ usdCnyClose: null, stockQuotes: [usQuote(), aQuote()] });
  });
  it('accepts the existing USD validator exact 30-minute bound and MySQL real wall-clock format', () => {
    const p = payload();
    p.fx.usd = { ...usd(), asOf: `${anchor} 14:35:00`, lockedAt: `${anchor} 15:05:00` };
    expect(read(p).usdCnyClose).toMatchObject({ asOf: `${anchor}T06:35:00.000Z`, lockedAt: `${anchor}T07:05:00.000Z` });
  });
  it.each([
    ['pair', { pair: 'USD/CNY' }], ['snapshot', { snapshotDate: '2026-11-28' }],
    ['forex anchor', { forexSnapshotDate: '2026-11-26' }], ['missing forex anchor', { forexSnapshotDate: undefined }],
    ['carried flag', { carried: true }], ['lock', { lockedAt: '2026-11-28T15:05:00+08:00' }],
    ['zero composite', { usdtCnyRate: 0 }], ['infinite composite', { usdtCnyRate: Infinity }],
    ['composite inconsistent', { usdtCnyRate: 8 }], ['source absent', { source: '' }],
    ['composite source', { source: 'sina_usdcny' }], ['USD zero', { usdCnyRate: 0 }],
    ['USD negative', { usdCnyRate: -1 }], ['USD infinite', { usdCnyRate: Infinity }],
    ['USD too large', { usdCnyRate: 100 }], ['USD missing', { usdCnyRate: undefined }],
    ['USD source fake', { usdCnySource: 'invented' }], ['USD source missing', { usdCnySource: undefined }],
    ['USD asOf missing', { usdCnyAsOf: undefined }], ['USD asOf old', { usdCnyAsOf: `${anchor}T14:34:59+08:00` }],
    ['USD asOf after cutoff', { usdCnyAsOf: `${anchor}T15:05:01+08:00` }],
    ['USD asOf future', { usdCnyAsOf: '2026-11-30T15:05:00+08:00' }],
    ['composite asOf wrong', { asOf: `${anchor}T15:05:00+08:00` }],
    ['observation future', { observedAt: '2026-11-30T15:05:03+08:00' }],
    ['observation after publication', { observedAt: `${anchor}T16:00:01+08:00` }],
    ['observation before cutoff', { observedAt: `${anchor}T15:04:59+08:00` }],
    ['policy missing with parity source', { conversionPolicy: undefined }], ['policy unapproved', { conversionPolicy: 'other' }],
    ['USDT/USD source missing', { usdtUsdSource: undefined }], ['USDT/USD rate missing', { usdtUsdRate: undefined }],
    ['USDT/USD parity mismatch', { usdtUsdRate: 1.1 }], ['USDT/USD asOf fake', { usdtUsdAsOf: `${anchor}T15:04:59+08:00` }],
  ])('invalid bridge %s cannot supply its USD leg without full composite validation', (_name, patch) => {
    const p = payload();
    p.fx.usd = null;
    (p.fx as unknown as Record<string, unknown>).usdt = { ...usdt(), ...patch };
    expect(read(p)).toEqual({ usdCnyClose: null, stockQuotes: [usQuote(), aQuote()] });
  });
  it.each([undefined, null, [], 7, {}, { usd: null, usdt: null }])('missing/malformed fx %j preserves verified stocks only', fx => {
    expect(read({ ...payload(), fx })).toEqual({ usdCnyClose: null, stockQuotes: [usQuote(), aQuote()] });
  });
});

describe('stock quote identity, date and capture validation', () => {
  it.each([
    ['crypto', cryptoQuote()], ['crypto with USD currency', { ...cryptoQuote(), currency: 'USD', source: 'unified_close_yahoo' }],
    ['crypto disguised source', { ...cryptoQuote(), source: 'unified_close_sina' }],
    ['bad symbol', { ...aQuote(), symbol: 'CRYPTO:UNI-PERP' }], ['null symbol', { ...aQuote(), symbol: null }],
    ['A old date', { ...aQuote(), priceDate: '2026-11-26' }], ['A weekend date', { ...aQuote(), priceDate: '2026-11-28' }],
    ['A future date', { ...aQuote(), priceDate: '2026-11-30' }], ['US stale date', { ...usQuote(), priceDate: '2026-11-24' }],
    ['US Thanksgiving', { ...usQuote(), priceDate: '2026-11-26' }], ['US same-day date', { ...usQuote(), priceDate: anchor }],
    ['US future date', { ...usQuote(), priceDate: '2026-11-30' }], ['USD currency mismatch', { ...usQuote(), currency: 'USDT' }],
    ['CNY currency mismatch', { ...aQuote(), currency: 'USD' }],
    ['zero price', { ...aQuote(), price: 0 }], ['negative price', { ...aQuote(), price: -1 }],
    ['NaN price', { ...aQuote(), price: NaN }], ['infinite price', { ...aQuote(), price: Infinity }],
    ['string price', { ...aQuote(), price: '1510.5' }], ['fake source', { ...aQuote(), source: 'live_quote' }],
    ['crypto source', { ...aQuote(), source: 'crypto_close_gate_1505' }], ['US legacy source', { ...usQuote(), source: 'close' }],
    ['bad capture', { ...aQuote(), updatedAt: 'bad' }], ['non-string capture', { ...aQuote(), updatedAt: 0 }],
    ['normalized invalid date capture', { ...aQuote(), updatedAt: '2026-02-30T16:00:00+08:00' }],
    ['A preclose capture', { ...aQuote(), updatedAt: `${anchor}T14:59:59+08:00` }],
    ['US preclose capture', { ...usQuote(), updatedAt: '2026-11-26T04:59:59+08:00' }],
    ['postpublication capture', { ...aQuote(), updatedAt: `${anchor}T16:00:01+08:00` }],
    ['future capture', { ...aQuote(), updatedAt: '2026-11-30T16:00:00+08:00' }],
    ['malformed object', {}], ['array', []], ['null', null], ['primitive', 9],
  ])('filters %s without losing valid historical quotes or FX', (_name, bad) => {
    const p = payload();
    (p as unknown as Record<string, unknown>).quotes = [bad, usQuote(), aQuote(), bad];
    const evidence = read(p);
    expect(evidence.stockQuotes).toEqual([usQuote(), aQuote()]);
    expect(evidence.usdCnyClose).not.toBeNull();
  });
  it('keeps multiple trustworthy same-symbol captures with original order/source/date/time and no zero pollution', () => {
    const p = payload();
    const earlier = { ...aQuote(), price: 1509, updatedAt: `${anchor}T15:00:00+08:00`, source: 'close' };
    const later = { ...aQuote(), price: 1511, updatedAt: `${anchor}T15:10:00+08:00`, source: 'unified_close_tushare' };
    p.quotes = [earlier, { ...aQuote(), price: 0 }, later, usQuote()];
    expect(read(p).stockQuotes).toEqual([earlier, later, usQuote()]);
  });
  it.each([undefined, null, {}, 'quotes', 3])('invalid/missing quotes %j preserve the independent USD leg', quotes => {
    const evidence = read({ ...payload(), quotes });
    expect(evidence.stockQuotes).toEqual([]);
    expect(evidence.usdCnyClose?.usdCnyRate).toBe(6.6704);
  });
});

describe('input immutability and malformed-object isolation', () => {
  it('does not mutate frozen object rows, payload, fx, quotes or request scope, and copies output quotes', () => {
    const p = payload(), before = JSON.stringify(p);
    const rows = freezeDeep([row(p)]), frozenScope = freezeDeep({ ...scope });
    const evidence = readCryptoPublishedAnchorEvidence(rows, frozenScope, now);
    expect(JSON.stringify(p)).toBe(before);
    expect(evidence.stockQuotes).toEqual([usQuote(), aQuote()]);
    expect(evidence.stockQuotes[0]).not.toBe(p.quotes[0]);
    expect(evidence.usdCnyClose).not.toBe(p.fx.usd);
    evidence.stockQuotes[0].price = 1;
    expect(p.quotes[0].price).toBe(275.5);
  });
  it('does not rewrite immutable JSON bytes on successful or rejected reads', () => {
    const bytes = JSON.stringify(payload()), rows = freezeDeep([row(bytes)]);
    expect(readCryptoPublishedAnchorEvidence(rows, scope, now).stockQuotes).toHaveLength(2);
    expect(readCryptoPublishedAnchorEvidence(rows, { ...scope, categoryId: 90251 }, now)).toEqual(empty);
    expect(rows[0].payload).toBe(bytes);
  });
  it('malformed quote getter cannot poison other valid quote evidence', () => {
    const p = payload();
    const bad = { get symbol(): string { throw new Error('bad quote'); } };
    (p as unknown as Record<string, unknown>).quotes = [bad, usQuote(), aQuote()];
    expect(read(p).stockQuotes).toEqual([usQuote(), aQuote()]);
  });
  it('malformed row getter fails closed without escaping to the publisher', () => {
    const bad = { get payload(): never { throw new Error('bad row'); } };
    expect(() => readCryptoPublishedAnchorEvidence([bad], scope, now)).not.toThrow();
    expect(readCryptoPublishedAnchorEvidence([bad], scope, now)).toEqual(empty);
  });
});

// Synthetic historical pause-close shapes only; no real financial files are read.
function pauseQuotes(): CryptoCalendarQuote[] {
  return [
    { symbol: 'CRYPTO:HYPE-USDT', price: 32.1, currency: 'USDT', priceDate: '2026-11-22',
      source: 'crypto_close_gate_1505', updatedAt: '2026-11-22T15:05:03+08:00', cutoffAt: '2026-11-22T15:05:00+08:00' },
    { symbol: 'CRYPTO:SOL-USDT', price: 140.2, currency: 'USDT', priceDate: '2026-11-24',
      source: 'crypto_close_htx_1505', updatedAt: '2026-11-24T15:05:04+08:00', cutoffAt: '2026-11-24T15:05:00+08:00' },
    { symbol: 'CRYPTO:AAVE-USDT', price: 190.3, currency: 'USDT', priceDate: '2026-11-26',
      source: 'crypto_close_gate_1505', updatedAt: '2026-11-26T15:05:03+08:00', cutoffAt: '2026-11-26T15:05:00+08:00' },
    { symbol: '603885.SH', price: 12.34, currency: 'CNY', priceDate: '2026-11-23',
      source: 'unified_close_sina', updatedAt: '2026-11-23T15:05:03+08:00' },
  ];
}
function pausePayload(): CryptoPortfolioDailyPayload {
  const p = payload(); p.quotes = [...pauseQuotes(), ...p.quotes]; return p;
}
const pauseRequests = () => pauseQuotes().map(q => ({ symbol: q.symbol, priceDate: q.priceDate }));
const readPauses = (p: unknown = pausePayload(), requests = pauseRequests()) =>
  readCryptoPublishedPauseQuotes([row(p)], scope, requests, now);

describe('published explicit historical pause-close evidence', () => {
  it.each(pauseQuotes())('reuses only requested $symbol on $priceDate with original evidence', quote => {
    expect(readPauses(pausePayload(), [{ symbol: quote.symbol, priceDate: quote.priceDate }])).toEqual([quote]);
  });
  it('no requests return no crypto or stock prices, and the original helper still excludes crypto', () => {
    expect(readPauses(pausePayload(), [])).toEqual([]);
    expect(read(pausePayload()).stockQuotes).toEqual([usQuote(), aQuote()]);
  });
  it('exact symbol AND date are required; unrequested current crypto never leaks', () => {
    expect(readPauses(pausePayload(), [
      { symbol: 'CRYPTO:HYPE-USDT', priceDate: '2026-11-24' },
      { symbol: 'CRYPTO:UNI-USDT', priceDate: '2026-11-22' },
      pauseRequests()[1],
    ])).toEqual([pauseQuotes()[1]]);
  });
  it.each([
    { symbol: 'CRYPTO:HYPE-USDT', priceDate: '2026-02-30' },
    { symbol: 'CRYPTO:HYPE-USDT', priceDate: '2026-11-29' },
    { symbol: '603885.SH', priceDate: '2026-11-22' },
    { symbol: 'AAPL', priceDate: '2026-11-26' },
    { symbol: 'AAPL', priceDate: '2026-11-27' },
  ])('ignores invalid/future/non-session or post-US-anchor request %j', bad => {
    const p = pausePayload();
    p.quotes.push({ ...pauseQuotes()[0], ...bad });
    expect(readPauses(p, [bad, pauseRequests()[1]])).toEqual([pauseQuotes()[1]]);
  });
  it.each([
    { ledgerId: 38 }, { policyVersion: 'old' }, { activationDate: '2026-11-28' },
    { total: { ready: false, priced: true, totalPnl: 1 } },
    { total: { ready: true, priced: false, totalPnl: 1 } },
    { total: { ready: true, status: 'pending_verification', totalPnl: 1 } },
    { total: { ready: true, totalPnl: 1, marketValue: Infinity } },
  ])('invalid real publication %j rejects all pause evidence', patch => {
    expect(readPauses({ ...pausePayload(), ...patch })).toEqual([]);
  });
  it.each([
    { updatedAt: `${anchor}T16:00:01+08:00` },
    { updatedAt: '2026-11-30T15:05:03+08:00' },
    { updatedAt: '2026-11-22T15:04:59+08:00' },
    { price: 0, source: 'live_quote' },
  ])('invalid close/capture %j does not poison another valid pause quote', patch => {
    const p = pausePayload(); p.quotes[0] = { ...p.quotes[0], ...patch };
    expect(readPauses(p)).toEqual(pauseQuotes().slice(1));
  });
  it('keeps valid multiple captures in stored order, ignores malformed requests and quotes independently', () => {
    const p = pausePayload(), q = pauseQuotes()[0];
    const later = { ...q, price: 32.2, updatedAt: `${anchor}T16:00:00+08:00` };
    const bad = { get symbol(): never { throw new Error('malformed'); } };
    (p as unknown as Record<string, unknown>).quotes = [bad, q, null, later];
    const requests = [bad, null, {}, { symbol: 3, priceDate: anchor }, pauseRequests()[0]];
    expect(readCryptoPublishedPauseQuotes([row(p)], scope, requests as unknown as ReturnType<typeof pauseRequests>, now)).toEqual([q, later]);
  });
  it('frozen rows, payload, requests and scope remain unchanged and output quotes are copies', () => {
    const p = pausePayload(), before = JSON.stringify(p);
    const requests = freezeDeep(pauseRequests()), rows = freezeDeep([row(p)]), frozenScope = freezeDeep({ ...scope });
    const result = readCryptoPublishedPauseQuotes(rows, frozenScope, requests, now);
    expect(result).toEqual(pauseQuotes());
    expect(result[0]).not.toBe(p.quotes[0]);
    result[0].price = 1;
    expect(JSON.stringify(p)).toBe(before);
    expect(requests).toEqual(pauseRequests());
  });
  it('supports payload-only immutable JSON and the Date.now default', () => {
    const bytes = JSON.stringify(pausePayload()), spy = vi.spyOn(Date, 'now').mockReturnValue(now);
    try {
      const rows = freezeDeep([{ payload: bytes }]);
      expect(readCryptoPublishedPauseQuotes(rows, scope, pauseRequests())).toEqual(pauseQuotes());
      expect(rows[0].payload).toBe(bytes);
    } finally { spy.mockRestore(); }
  });
  it.each(['2026-11-28', '2026-11-29'])('accepts a genuine %s natural-day source while restricting stock market anchors', date => {
    const p = { ...pausePayload(), snapshotDate: date, publishedAt: `${date}T16:00:00+08:00` };
    const weekendScope = { ...scope, anchor: date };
    const futureUs = { ...usQuote(), priceDate: '2026-11-27', updatedAt: '2026-11-28T02:00:00+08:00' };
    p.quotes.push(futureUs);
    const requests = [...pauseRequests(), { symbol: futureUs.symbol, priceDate: futureUs.priceDate }];
    expect(readCryptoPublishedPauseQuotes([{ payload: p }], weekendScope, requests, now)).toEqual(pauseQuotes());
    expect(readCryptoPublishedAnchorEvidence([{ payload: p }], weekendScope, now)).toEqual(empty);
  });
  it('malformed payload, scope, publication times and optional returned metadata fail closed', () => {
    for (const bad of [null, [], 'broken JSON', { ...pausePayload(), publishedAt: 'bad' },
      { ...pausePayload(), publishedAt: '2026-11-30T16:00:00+08:00' }]) expect(readPauses(bad)).toEqual([]);
    expect(readCryptoPublishedPauseQuotes([row(pausePayload())], { ...scope, categoryId: 90251 }, pauseRequests(), now)).toEqual([]);
    expect(readCryptoPublishedPauseQuotes([{ ...row(pausePayload()), category_id: 90251 }], scope, pauseRequests(), now)).toEqual([]);
    expect(readCryptoPublishedPauseQuotes([row(pausePayload())], scope, pauseRequests(), NaN)).toEqual([]);
  });
  it('missing or malformed quote lists yield no evidence', () => {
    for (const quotes of [undefined, null, {}, 'quotes']) expect(readPauses({ ...pausePayload(), quotes })).toEqual([]);
  });
  it('single-row requirement rejects absent, malformed or duplicate publications', () => {
    for (const rows of [[], [null], [row(pausePayload()), row(pausePayload())]]) {
      expect(readCryptoPublishedPauseQuotes(rows, scope, pauseRequests(), now)).toEqual([]);
    }
  });
});
