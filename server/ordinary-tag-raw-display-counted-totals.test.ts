import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OrdinaryTagDownsideRule } from '../shared/ordinary-tag-downside';
import type { UserTagDownsideOverride } from '../shared/user-tag-downside-override';
import { projectLedger37OrdinaryReturnDto } from './ledger37-return-dto';
import {
  buildOrdinaryDownsideScopes, buildOrdinaryRawDisplayScope, ordinaryDownsideChartPoints,
  ordinaryOverviewDailyReturn, sumOrdinaryDownsideDailyPnl,
  type OrdinaryDownsideCategory, type OrdinaryDownsidePoint,
} from '../client/src/lib/ordinary-tag-downside-valuation-display';

const mocks = vi.hoisted(() => ({ getDbConnection: vi.fn(), execute: vi.fn(), readRules: vi.fn(), readOverrides: vi.fn() }));
vi.mock('./db', () => ({ getDbConnection: mocks.getDbConnection }));
vi.mock('./encryption', () => ({ decryptValue: (value: string) => value, isEncrypted: (value: string) => value.startsWith('enc:v1:') }));
vi.mock('./ordinary-tag-downside-rules', () => ({ readAllOrdinaryTagDownsideRules: mocks.readRules }));
vi.mock('./user-tag-downside-overrides', () => ({ readUserTagDownsideOverrides: mocks.readOverrides }));
import {
  buildOrdinaryTagDownsideValuation, getMyOrdinaryTagDownsideValuations,
  type BuildOrdinaryTagDownsideValuationInput, type OrdinaryTagDownsideValuationRecord,
} from './ordinary-tag-downside-valuation';

const TODAY = '2026-11-26';
const CATEGORIES = [{ id: 10, name: '普通', accountingMode: 'manual_balance' }];
const RULE: OrdinaryTagDownsideRule = { ledgerId: 37, categoryId: 10, userId: 100, version: 1,
  enabled: true, thresholdAmount: 1000, downsidePercent: 0, startDate: '2026-11-02', createdAt: '2026-11-25T01:02:03.000Z' };
const BALANCES = { 普通: 1000, 普通__ratio: 100, 普通__startDate: '2026-11-02' };
function point(date = TODAY, extra: Partial<OrdinaryDownsidePoint> = {}): OrdinaryDownsidePoint {
  return { date, balance: 900, pnl: 0, dailyPnl: 0, rawPnl: 100, rawDailyPnl: 100,
    capitalChange: 200, withdrawToDate: 50, capitalChangeToday: 200, withdrawToday: 50, ...extra };
}
function category(points = [point()], extra: Partial<OrdinaryDownsideCategory> = {}): OrdinaryDownsideCategory {
  return { categoryId: 10, categoryName: '普通', status: 'ready', points,
    latestDate: points.at(-1)?.date ?? null, totalPnl: points.at(-1)?.pnl ?? null,
    todayPnl: points.at(-1)?.date === TODAY ? points.at(-1)?.dailyPnl ?? null : null, ...extra };
}
function scopes(result = category(), isVisibleDate = (_name: string, _date: string) => true) {
  const response = projectLedger37OrdinaryReturnDto({ ledgerId: 37, categories: [result] }, { ledgerId: 37, canManage: false });
  const counted = buildOrdinaryDownsideScopes(37, CATEGORIES, response, isVisibleDate).get(10)!;
  return { counted, raw: buildOrdinaryRawDisplayScope(counted, TODAY) };
}
function record(date: string, amount: number | string | null, extra: Partial<OrdinaryTagDownsideValuationRecord> = {}): OrdinaryTagDownsideValuationRecord {
  return { ledgerId: 37, categoryId: 10, recordDate: date, amount, type: 'income', recordId: 1,
    createdAt: '2026-11-26 01:00:00.000000', ...extra };
}
function transfer(date: string, amount: number | string | null, description: string): OrdinaryTagDownsideValuationRecord {
  return record(date, amount, { type: 'transfer', description });
}
function build(records: OrdinaryTagDownsideValuationRecord[], extra: Partial<BuildOrdinaryTagDownsideValuationInput> = {}) {
  return buildOrdinaryTagDownsideValuation({ ledgerId: 37, userId: 201, categoryId: 10, categoryName: '普通',
    balances: BALANCES, records, rules: [RULE], today: TODAY, ...extra });
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getDbConnection.mockImplementation(() => { throw new Error('real DB forbidden'); });
  mocks.readOverrides.mockResolvedValue([]);
});
afterEach(() => { vi.useRealTimers(); });

describe('per-tag raw display scope, counted totals preserved', () => {
  it('counted zero does not replace nonzero raw; display chart/daily sum use raw without a second ratio', () => {
    const input = category([point('2026-11-02', { rawPnl: 40, rawDailyPnl: 40 }), point(TODAY, { rawDailyPnl: 60 })]);
    const snapshot = JSON.stringify(input);
    const { counted, raw } = scopes(input);
    expect(counted.totalPnl).toBe(0); expect(counted.todayPnl).toBe(0);
    expect(counted.points.map(p => p.dailyPnl)).toEqual([0, 0]);
    expect(raw.totalPnl).toBe(100); expect(raw.todayPnl).toBe(60);
    expect(raw.latestPoint).toBe(raw.pointByDate.get(TODAY));
    expect(raw.latestPoint?.pnl).toBe(100); expect(raw.points.map(p => p.dailyPnl)).toEqual([40, 60]);
    expect(ordinaryOverviewDailyReturn(raw, TODAY)).toEqual({ amount: 60, date: TODAY });
    expect(ordinaryOverviewDailyReturn(counted, TODAY)).toEqual({ amount: 0, date: TODAY });
    expect(sumOrdinaryDownsideDailyPnl(raw.points)).toBe(100);
    expect(ordinaryDownsideChartPoints(raw, 1000, 100).at(-1)).toMatchObject({ pnl: 100, pctInitial: 100 / 1200 * 100, pctMargin: 100 });
    expect(JSON.stringify(input)).toBe(snapshot);
    for (const key of ['balance', 'capitalChange', 'withdrawToDate', 'capitalChangeToday', 'withdrawToday'] as const) {
      expect(raw.latestPoint?.[key]).toBe(counted.latestPoint?.[key]);
    }
  });

  it('real zero raw balance and zero return remain computable', () => {
    const { raw } = scopes(category([point(TODAY, { balance: 0, pnl: 77, dailyPnl: 77, rawPnl: 0, rawDailyPnl: 0 })]));
    expect(raw.totalPnl).toBe(0); expect(raw.todayPnl).toBe(0); expect(raw.latestPoint?.balance).toBe(0);
    expect(ordinaryOverviewDailyReturn(raw, TODAY)).toEqual({ amount: 0, date: TODAY });
  });

  it('explicit today drives raw today even when counted today is null, never inferred from the counted amount', () => {
    const { counted, raw } = scopes(category([point()], { todayPnl: null }));
    expect(counted.todayPnl).toBeNull(); expect(raw.todayPnl).toBe(100);
    const old = scopes(category([point('2026-11-25', { rawDailyPnl: 12 })], { todayPnl: 888 })).raw;
    expect(old.todayPnl).toBeNull();
    expect(ordinaryOverviewDailyReturn(old, TODAY)).toEqual({ amount: 12, date: '2026-11-25' });
    const future = scopes(category([point('2026-11-27')])).raw;
    expect(future.todayPnl).toBeNull(); expect(ordinaryOverviewDailyReturn(future, TODAY)).toEqual({ amount: null, date: null });
  });

  it.each([undefined, null, NaN, Infinity, '100'])('unknown/invalid raw %s never falls back to counted, a daily sum or balance formula', value => {
    const { counted, raw } = scopes(category([point(TODAY, { pnl: 888, dailyPnl: 777,
      rawPnl: value as number | null, rawDailyPnl: value as number | null })]));
    expect(counted.totalPnl).toBe(888); expect(counted.todayPnl).toBe(777);
    expect(raw.totalPnl).toBeNull(); expect(raw.todayPnl).toBeNull();
    expect(raw.latestPoint?.pnl).toBeNull(); expect(raw.latestPoint?.dailyPnl).toBeNull();
    expect(ordinaryOverviewDailyReturn(raw, TODAY)).toEqual({ amount: null, date: null });
  });

  it('missing raw daily remains null even when raw cumulative is known, including old-day overview', () => {
    const { raw } = scopes(category([point('2026-11-25', { rawDailyPnl: undefined })]));
    expect(raw.totalPnl).toBe(100); expect(raw.latestPoint?.dailyPnl).toBeNull();
    expect(ordinaryOverviewDailyReturn(raw, TODAY)).toEqual({ amount: null, date: null });
    expect(sumOrdinaryDownsideDailyPnl(raw.points)).toBeNull();
  });

  it.each(['pending', 'no_data'] as const)('%s never promotes known-looking raw fields to a ready return', status => {
    const { raw } = scopes(category([point()], { status }));
    expect(raw.status).toBe(status); expect(raw.totalPnl).toBeNull(); expect(raw.todayPnl).toBeNull();
    expect(ordinaryOverviewDailyReturn(raw, TODAY)).toEqual({ amount: null, date: null });
  });

  it('latest missing balance/return does not resurrect a previous ready raw day', () => {
    const { raw } = scopes(category([point('2026-11-25'), point(TODAY, { balance: null, rawPnl: null, rawDailyPnl: null })], { status: 'pending' }));
    expect(raw.latestDate).toBe(TODAY); expect(raw.points[0].pnl).toBe(100);
    expect(raw.totalPnl).toBeNull(); expect(raw.todayPnl).toBeNull();
    expect(ordinaryOverviewDailyReturn(raw, TODAY)).toEqual({ amount: null, date: null });
  });

  it('clipping uses only visible raw latest cumulative; never treats a historical day or clipped response as today', () => {
    const input = category([point('2026-11-25', { rawPnl: 40, rawDailyPnl: 40 }), point()]);
    const { counted, raw } = scopes(input, (_name, date) => date < TODAY);
    expect(counted.totalPnl).toBe(0); expect(raw.totalPnl).toBe(40); expect(raw.todayPnl).toBeNull();
    expect(raw.points.map(p => p.date)).toEqual(['2026-11-25']); expect(raw.pointByDate.has(TODAY)).toBe(false);
    expect(ordinaryOverviewDailyReturn(raw, TODAY)).toEqual({ amount: 40, date: '2026-11-25' });
    const prefixClip = scopes(input, (_name, date) => date === TODAY).raw;
    expect(prefixClip.totalPnl).toBe(100); expect(prefixClip.todayPnl).toBeNull();
    const empty = scopes(input, () => false).raw;
    expect(empty.points).toEqual([]); expect(empty.totalPnl).toBeNull(); expect(empty.todayPnl).toBeNull();
  });

  it('waiting authorization remains an empty pending raw scope', () => {
    const counted = buildOrdinaryDownsideScopes(37, CATEGORIES, undefined, () => true, true).get(10)!;
    const raw = buildOrdinaryRawDisplayScope(counted, TODAY);
    expect(raw).toMatchObject({ status: 'pending', points: [], latestDate: null, totalPnl: null, todayPnl: null });
  });

  it('counted scope, raw scope and charts strip unexpected server rule fields via allowlists', () => {
    const payload = Object.assign(category([Object.assign(point(), { countedBalance: 876543210, ruleVersion: 99,
      thresholdAmount: 765432109, downsidePercent: 23, privateNote: 'secret' })]), { rules: [{ version: 99 }], userId: 987654321 });
    const { counted, raw } = scopes(payload);
    expect(counted.latestPoint?.rawPnl).toBe(100); expect(counted.latestPoint?.rawDailyPnl).toBe(100);
    expect(Object.keys(raw.latestPoint!).sort()).toEqual(['balance', 'capitalChange', 'capitalChangeToday', 'dailyPnl', 'date', 'pnl', 'withdrawToDate', 'withdrawToday']);
    for (const output of [counted, raw, ordinaryDownsideChartPoints(counted, 1000, 100), ordinaryDownsideChartPoints(raw, 1000, 100)]) {
      expect(JSON.stringify(output)).not.toMatch(/countedBalance|ruleVersion|thresholdAmount|downsidePercent|privateNote|secret|userId|rules|876543210|765432109/);
    }
    const maliciousScope = { ...counted, points: payload.points };
    expect(JSON.stringify(buildOrdinaryRawDisplayScope(maliciousScope, TODAY))).not.toMatch(/countedBalance|ruleVersion|thresholdAmount|downsidePercent|secret/);
  });
});

describe('server rawDailyPnl maps true uncounted daily series without changing counted fields', () => {
  it('counted zero/raw nonzero and real zero balance have independent daily fields', () => {
    const result = build([record('2026-11-02', 1000), record(TODAY, 0)]);
    expect(result).toMatchObject({ status: 'ready', totalPnl: 0, todayPnl: 0 });
    expect(result.points[1]).toMatchObject({ balance: 0, rawPnl: 1000, rawDailyPnl: 1000, pnl: 0, dailyPnl: 0 });
    const { raw } = scopes(result);
    expect(raw.totalPnl).toBe(1000); expect(raw.todayPnl).toBe(1000);
    expect(mocks.getDbConnection).not.toHaveBeenCalled();
  });

  it('pre-entry bridge affects only cumulative raw; first and later daily returns stay original intervals', () => {
    const rows = [record('2026-10-29', 950), record('2026-10-30', 900), record('2026-11-02', 800), record(TODAY, 700)];
    const result = build(rows, { rules: [{ ...RULE, downsidePercent: 30 }], balances: { ...BALANCES, 普通__ratio: 50 } });
    expect(result.points.map(p => p.date)).toEqual(['2026-11-02', TODAY]);
    expect(result.points.map(p => p.rawPnl)).toEqual([100, 150]);
    expect(result.points.map(p => p.rawDailyPnl)).toEqual([50, 50]);
    expect(result.points.map(p => p.pnl)).toEqual([65, 80]); expect(result.points.map(p => p.dailyPnl)).toEqual([15, 15]);
    expect(result.totalPnl).toBe(80); expect(result.todayPnl).toBe(15);
    const { raw } = scopes(result);
    expect(raw.totalPnl).toBe(150); expect(raw.todayPnl).toBe(50);
    // The bridge is intentionally not part of the sum of daily interval performance.
    expect(sumOrdinaryDownsideDailyPnl(raw.points)).toBe(100);
  });

  it('verified add/reduce/withdraw intervals stay unscaled and cashflow-neutral in both channels', () => {
    const result = build([record('2026-11-02', 900), transfer('2026-11-03', 200, 'capital_add'),
      transfer('2026-11-04', 100, 'capital_reduce'), transfer('2026-11-05', 50, 'withdraw'), record(TODAY, 950)],
    { balances: { ...BALANCES, 普通__ratio: 50 } });
    expect(result.points[1]).toMatchObject({ rawPnl: 50, rawDailyPnl: 0, pnl: 0, dailyPnl: 0,
      capitalChange: 100, withdrawToDate: 50, capitalChangeToday: 100, withdrawToday: 50 });
    const { raw } = scopes(result);
    expect(raw.totalPnl).toBe(50); expect(raw.todayPnl).toBe(0);
    expect(raw.latestPoint).toMatchObject({ capitalChange: 100, withdrawToDate: 50, balance: 950 });
  });

  it('missing balance retains null daily, carrying only verified cashflow to the next real point', () => {
    const result = build([record('2026-11-02', 900), transfer('2026-11-03', 100, 'capital_add'), record('2026-11-03', null),
      transfer('2026-11-04', 50, 'withdraw'), record(TODAY, 950)]);
    expect(result.points.map(p => p.rawDailyPnl)).toEqual([100, null, 0]);
    expect(result.points[2]).toMatchObject({ rawPnl: 100, capitalChangeToday: 100, withdrawToday: 50 });
    const pending = build([record('2026-11-02', 900), record(TODAY, null)]);
    expect(pending).toMatchObject({ status: 'pending', totalPnl: null, todayPnl: null });
    expect(pending.points[1]).toMatchObject({ rawPnl: null, rawDailyPnl: null, pnl: null, dailyPnl: null });
  });

  it.each([{ 普通: null }, { 普通__startDate: '' }, { 普通__startDate: '2026-12-01' }, { 普通__ratio: '' }])('missing/invalid entry evidence %j is never raw zero', patch => {
    const result = build([record(TODAY, 0)], { balances: { ...BALANCES, ...patch } });
    expect(result.status).toBe('pending'); expect(result.totalPnl).toBeNull();
    expect(result.points.every(p => p.rawPnl === null && p.rawDailyPnl === null)).toBe(true);
    const { raw } = scopes(result);
    expect(raw.totalPnl).toBeNull(); expect(raw.todayPnl).toBeNull();
  });

  it('explicit ratio zero gives true raw zero; no records remains no_data and missing flow rejects', () => {
    const zero = build([record(TODAY, 0)], { balances: { ...BALANCES, 普通__ratio: 0 } });
    expect(zero.points[0]).toMatchObject({ rawPnl: 0, rawDailyPnl: 0, pnl: 0, dailyPnl: 0 });
    expect(build([])).toMatchObject({ status: 'no_data', points: [], totalPnl: null, todayPnl: null });
    expect(() => build([transfer(TODAY, null, 'capital_add'), record(TODAY, 900)])).toThrow();
  });

  it('pause excludes future balance and its cashflow; raw overview shows only actual frozen day', () => {
    const result = build([record('2026-11-02', 900), record('2026-11-03', 800), transfer(TODAY, 5000, 'capital_add'), record(TODAY, 5000)],
    { balances: { ...BALANCES, 普通__pauseDate: '2026-11-03' } });
    expect(result.latestDate).toBe('2026-11-03'); expect(result.todayPnl).toBeNull();
    expect(result.points[1]).toMatchObject({ rawPnl: 200, rawDailyPnl: 100, capitalChange: 0 });
    const { raw } = scopes(result);
    expect(raw.todayPnl).toBeNull(); expect(ordinaryOverviewDailyReturn(raw, TODAY)).toEqual({ amount: 100, date: '2026-11-03' });
  });

  it('exemption follows the same raw evidence and does not fabricate missing entry/initial', () => {
    const exemption: UserTagDownsideOverride = { ledgerId: 37, categoryId: 10, targetUserId: 201,
      actorUserId: 100, version: 1, mode: 'exempt', createdAt: '2026-11-26T00:00:00.000Z' };
    const rows = [record('2026-11-02', 900), record(TODAY, 800)];
    const snapshot = JSON.stringify({ rows, exemption, RULE });
    const exempt = build(rows, { userTagDownsideOverrides: [exemption] });
    expect(exempt.points.map(p => [p.rawPnl, p.rawDailyPnl, p.pnl, p.dailyPnl])).toEqual([[100, 100, 100, 100], [200, 100, 200, 100]]);
    const missing = build(rows, { userTagDownsideOverrides: [exemption], balances: { ...BALANCES, 普通: null } });
    expect(missing.status).toBe('pending'); expect(missing.points.every(p => p.rawPnl === null && p.rawDailyPnl === null)).toBe(true);
    expect(JSON.stringify({ rows, exemption, RULE })).toBe(snapshot);
  });

  it('each endpoint-returned eligible category includes rawDailyPnl, including pending, with SELECT-only mocked reads', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-26T08:00:00+08:00'));
    mocks.getDbConnection.mockResolvedValue({ execute: mocks.execute });
    mocks.readRules.mockResolvedValue(new Map([[10, [RULE]], [20, [{ ...RULE, categoryId: 20 }]]]));
    mocks.execute.mockImplementation(async (sql: string) => {
      expect(sql).toMatch(/^\s*SELECT\b/i);
      if (sql.includes('FROM ledger_members m')) return [[{ id: 1, ledgerId: 37, userId: 201, memberType: 'real',
        ownerId: 100, initialBalances: JSON.stringify({ ...BALANCES, 第二: 1000, 第二__startDate: '2026-11-02' }) }], []];
      if (sql.includes('FROM ledger_categories')) return [[{ id: 10, ledgerId: 37, name: '普通', parentId: null, isDefault: 0, accountingMode: 'manual_balance' },
        { id: 20, ledgerId: 37, name: '第二', parentId: null, isDefault: 0, accountingMode: 'manual_balance' }], []];
      if (sql.includes('FROM ledger_records')) return [[record(TODAY, 900), record(TODAY, null, { categoryId: 20 })], []];
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    const result = await getMyOrdinaryTagDownsideValuations({ ledgerId: 37, userId: 201 });
    expect(result.categories.map(c => c.categoryId)).toEqual([10, 20]);
    expect(result.categories[0].points[0]).toMatchObject({ rawPnl: 100, rawDailyPnl: 100, pnl: 0, dailyPnl: 0 });
    expect(result.categories[1].points[0]).toMatchObject({ rawPnl: null, rawDailyPnl: null });
    for (const c of result.categories) for (const p of c.points) {
      expect(Object.hasOwn(p, 'rawPnl')).toBe(true); expect(Object.hasOwn(p, 'rawDailyPnl')).toBe(true);
    }
    const member = projectLedger37OrdinaryReturnDto(result, { ledgerId: 37, canManage: false });
    const viewingAs = projectLedger37OrdinaryReturnDto(result, { ledgerId: 37, canManage: true, isViewingAs: true });
    expect(viewingAs).toEqual(member);
    expect(JSON.stringify(member)).not.toMatch(/ruleVersion|countedBalance|thresholdAmount|downsidePercent|userTagOverrideVersion/);
    for (const response of [member, viewingAs]) {
      const countedById = buildOrdinaryDownsideScopes(37, [...CATEGORIES, { id: 20, name: '第二' }], response);
      const raw = buildOrdinaryRawDisplayScope(countedById.get(10)!, TODAY);
      expect(countedById.get(10)?.totalPnl).toBe(0); expect(countedById.get(10)?.todayPnl).toBe(0);
      expect(raw.totalPnl).toBe(100); expect(raw.todayPnl).toBe(100);
      expect(ordinaryOverviewDailyReturn(raw, TODAY)).toEqual({ amount: 100, date: TODAY });
      const pendingRaw = buildOrdinaryRawDisplayScope(countedById.get(20)!, TODAY);
      expect(pendingRaw.totalPnl).toBeNull(); expect(pendingRaw.todayPnl).toBeNull();
    }
    expect(result.categories[0].points[0]).toHaveProperty('ruleVersion');
    expect(result.categories[0].points[0]).toHaveProperty('countedBalance');
    expect(mocks.execute).toHaveBeenCalledTimes(3); expect(mocks.readRules).toHaveBeenCalledTimes(1); expect(mocks.readOverrides).toHaveBeenCalledTimes(1);
  });
});
