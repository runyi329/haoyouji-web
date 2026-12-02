import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Ledger37HoldingSource } from '../shared/ledger37-ai-holdings';
import screenshotSeeds from './holding-source-screenshot-seeds.json';
import { getScreenshotHoldingSources, normalizeScreenshotHoldingSeed } from './holding-source-screenshots';
import { getExternalHoldingSources, mergeScreenshotHoldingSources, refreshExternalHoldingSources } from './holding-source-cache';
import { getManualExternalHoldingSources } from './holding-source-manual';
import { getMyLedger37HoldingSources } from './ledger37-holding-sources';

const mocks = vi.hoisted(() => ({ state: vi.fn(), r1: vi.fn(), member: vi.fn(), closed: vi.fn(), changes: vi.fn(), db: vi.fn(() => { throw new Error('No real DB'); }) }));
vi.mock('./db', () => ({ getDbConnection: mocks.db, getDbTransactionConnection: mocks.db }));
vi.mock('./ledger37-ai-presentation', () => ({ readLedger37PresentationState: mocks.state }));
vi.mock('./ledger-stock-portfolio', () => ({
  getMyLedger37R1HoldingSnapshot: mocks.r1,
  getMyLedger37MemberHoldingSnapshot: mocks.member,
  getMyLedger37MemberClosedTrades: mocks.closed,
  getMyLedger37MemberPositionChanges: mocks.changes,
}));
const source = (id: 'gates' | 'soros') => getScreenshotHoldingSources().find(row => row.id === id)!;
const capturedAt = '2026-12-02T20:36:21+08:00';
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks(); });

describe('reviewed Binance screenshot holding overlay', () => {
  it('keeps all ten Gates tickers and individual screenshot weights exactly', () => {
    const gates = source('gates');
    expect(getScreenshotHoldingSources()).toHaveLength(2);
    expect(gates).toMatchObject({ id: 'gates', displayName: '比尔·盖茨持股', entityName: '比尔·盖茨 · 币安持仓资料', kind: 'disclosure', status: 'available' });
    expect(gates.holdings.map(row => [row.symbol, row.weightPct])).toEqual([
      ['BRK.B', 20.74], ['CNI', 20.61], ['CAT', 17.23], ['WM', 13.99], ['DE', 7.99],
      ['ECL', 4.79], ['WMT', 2.92], ['FDX', 2.27], ['KOF', 2.25], ['WCN', 1.05],
    ]);
    expect(gates.holdings.every(row => row.stockName === row.symbol && row.currency === 'USD')).toBe(true);
  });

  it('replaces Soros with exactly ten original weights without borrowing historical SEC shares', () => {
    const soros = source('soros');
    expect(soros).toMatchObject({ id: 'soros', displayName: '索罗斯持股', entityName: '乔治·索罗斯 · 币安持仓资料', kind: 'disclosure', status: 'available' });
    expect(soros.holdings.map(row => [row.symbol, row.weightPct])).toEqual([
      ['INTC', 6.40], ['AMZN', 4.95], ['TSM', 4.71], ['GOOGL', 3.89], ['NVDA', 3.69],
      ['AAPL', 2.47], ['META', 2.07], ['ETR', 1.99], ['SPY', 1.95], ['AEP', 1.72],
    ]);
    const historical = getManualExternalHoldingSources().find(row => row.id === 'soros')!;
    expect(historical).toMatchObject({ kind: '13f', asOf: '2026-06-30', publishedAt: '2026-08-14' });
    expect(historical.holdings.length).toBeGreaterThan(10);
    expect(historical.holdings.every(row => typeof row.shares === 'string')).toBe(true);
    expect(soros.holdings.every(row => row.shares === null && row.stockName === row.symbol)).toBe(true);
  });

  it('leaves unknown dates, URL and shares null; receipt time is separate and DTOs contain no private paths', () => {
    for (const row of getScreenshotHoldingSources()) {
      expect(row).toMatchObject({ asOf: null, publishedAt: null, checkedAt: null, sourceUrl: null });
      expect(row.holdings.every(holding => holding.shares === null)).toBe(true);
      expect(row.snapshot).toMatchObject({ provider: 'binance', capturedAt, scope: 'core-holdings' });
      expect(row.memberPortfolio).toBeUndefined();
      expect(row.description).toContain('不是SEC正式披露');
      expect(row.coverageNote).toContain('10项核心持仓');
      expect(row.coverageNote).toContain('非完整个人资产');
      expect(row.coverageNote).toContain('股数与报告日期未提供');
      expect(row.coverageNote).toContain('截图收到时间不是报告日期');
      expect(Object.keys(row.holdings[0]).sort()).toEqual(['currency', 'shares', 'stockName', 'symbol', 'weightPct']);
      expect(JSON.stringify(row)).not.toMatch(/\/home\/|ordinary-save-auth|IMG_\d+|\.PNG|screenshots|filePath|rawPaths|accountId|userId|costBasis|returnPct|pnl|profit/);
    }
  });

  it('preserves exact USD market values, reported core totals and both unnormalized industry distributions, never returns', () => {
    const gates = source('gates'), soros = source('soros');
    expect(gates.snapshot).toMatchObject({ currentMarketValueUSD: '29890000000', previousMarketValueUSD: '32120000000', reportedCoreWeightPct: 93.85 });
    expect(soros.snapshot).toMatchObject({ currentMarketValueUSD: '4820000000', previousMarketValueUSD: '4040000000', reportedCoreWeightPct: 34.60 });
    expect(gates.snapshot!.industries).toEqual([
      { name: '工业', weightPct: 25.50 }, { name: '交通运输', weightPct: 22.89 }, { name: '多元金融', weightPct: 20.74 },
      { name: '公用事业', weightPct: 15.04 }, { name: '零售与电子商务', weightPct: 7.48 }, { name: '其他', weightPct: 8.35 },
    ]);
    expect(soros.snapshot!.industries).toEqual([
      { name: '半导体', weightPct: 19.49 }, { name: '公用事业', weightPct: 9.93 }, { name: '互联网与媒体', weightPct: 7.95 },
      { name: '零售与电子商务', weightPct: 7.09 }, { name: '软件与云端服务', weightPct: 6.84 }, { name: '其他', weightPct: 39.41 },
    ]);
    expect(soros.snapshot!.industries.reduce((sum, row) => sum + row.weightPct, 0)).toBeCloseTo(90.71, 10);
    expect(gates.holdings.reduce((sum, row) => sum + row.weightPct!, 0)).toBeCloseTo(93.84, 10);
    expect(soros.holdings.reduce((sum, row) => sum + row.weightPct!, 0)).toBeCloseTo(33.84, 10);
    for (const row of [gates, soros]) {
      expect(row.snapshot!.notes).toContain('比例不对齐');
      expect(row.snapshot!.notes).toContain('按原资料展示');
      expect(row.snapshot!.notes).toContain('不重算、不归一化');
      expect(row.snapshot!.notes).toContain('不是收益');
      expect(Object.keys(row.snapshot!).sort()).toEqual(['capturedAt', 'currentMarketValueUSD', 'industries', 'notes', 'previousMarketValueUSD', 'provider', 'reportedCoreWeightPct', 'scope']);
    }
  });

  it('strictly validates structure and each 0–100 weight but accepts partial totals even under earlier fake time', async () => {
    const invalid: unknown[] = [
      { ...screenshotSeeds[0], id: 'r1' },
      { ...screenshotSeeds[0], capturedAt: 'not-a-date' },
      { ...screenshotSeeds[0], currentMarketValueUSD: '29.89B' },
      { ...screenshotSeeds[0], privatePath: '/private' },
      { ...screenshotSeeds[0], holdings: screenshotSeeds[0].holdings.slice(1) },
      { ...screenshotSeeds[0], reportedCoreWeightPct: 101 },
      { ...screenshotSeeds[0], holdings: screenshotSeeds[0].holdings.map((row, index) => index === 0 ? { ...row, shares: '123' } : row) },
      { ...screenshotSeeds[0], holdings: screenshotSeeds[0].holdings.map((row, index) => index === 0 ? { ...row, weightPct: -1 } : row) },
      { ...screenshotSeeds[0], industries: [{ name: '其他', weightPct: 100.01 }] },
    ];
    for (const seed of invalid) expect(() => normalizeScreenshotHoldingSeed(seed)).toThrow('截图持仓资料');
    expect(() => normalizeScreenshotHoldingSeed({ ...screenshotSeeds[1], industries: [{ name: '其他', weightPct: 0 }] })).not.toThrow();
    vi.useFakeTimers(); vi.setSystemTime(new Date('2000-01-01T00:00:00Z')); vi.resetModules();
    const reloaded = await import('./holding-source-screenshots');
    expect(reloaded.getScreenshotHoldingSources()).toHaveLength(2);
    expect(reloaded.getScreenshotHoldingSources().every(row => row.snapshot!.capturedAt === capturedAt)).toBe(true);
    expect(reloaded.normalizeScreenshotHoldingSeed(screenshotSeeds[1]).snapshot!.reportedCoreWeightPct).toBe(34.60);
  });

  it('uses the actual complete cache/manual merge, keeps every other source and R1 unchanged, and prevents duplicate Soros', async () => {
    const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
    const external = getExternalHoldingSources();
    expect(external.map(row => row.id)).toEqual(['berkshire', 'pelosi', 'ark', 'nvidia', 'duan', 'soros', 'pershing', 'bridgewater', 'gates']);
    expect(external.filter(row => row.id === 'soros')).toHaveLength(1);
    expect(external.filter(row => row.id === 'gates')).toHaveLength(1);
    expect(external.find(row => row.id === 'soros')).toEqual(source('soros'));
    expect(external.find(row => row.id === 'gates')).toEqual(source('gates'));
    const manual = getManualExternalHoldingSources();
    for (const row of manual.filter(row => row.id !== 'soros')) expect(external.find(existing => existing.id === row.id)).toEqual(row);
    expect(external.find(row => row.id === 'berkshire')).toMatchObject({ kind: '13f', asOf: '2026-09-30', publishedAt: '2026-11-16', holdings: expect.any(Array) });
    expect(external.find(row => row.id === 'berkshire')!.holdings).toHaveLength(30);
    expect(external.find(row => row.id === 'nvidia')!.holdings).toHaveLength(8);
    expect(external.find(row => row.id === 'pelosi')).toMatchObject({ status: 'unavailable', holdings: [] });

    const input = { ledgerId: 37 as const, userId: 17 };
    const r1Holding = { symbol: 'NVDA', stockName: '英伟达', currency: 'USD', shares: '9007199254740993.00000001', weightPct: null };
    const snapshot = { viewerUserId: 17, aiEnabled: true, holdings: [r1Holding], valuationAsOf: null, reportingCurrency: null };
    mocks.state.mockResolvedValue({ isMember: true, context: { ledgerId: 37, viewerUserId: 17, aiEnabled: true, canManage: false, viewer: { userId: 17 } } });
    mocks.r1.mockResolvedValue(snapshot); mocks.member.mockResolvedValue({ ...snapshot, holdings: [] });
    mocks.closed.mockResolvedValue({ viewerUserId: 17, aiEnabled: true, closedTrades: [] });
    mocks.changes.mockResolvedValue({ viewerUserId: 17, aiEnabled: true, positionChanges: [] });
    const result = await getMyLedger37HoldingSources(input);
    expect(result.sources.slice(1)).toEqual(external);
    expect(result.sources[0]).toMatchObject({ id: 'r1', kind: 'internal', holdings: [r1Holding], memberPortfolio: { holdings: [], valuationAsOf: null, reportingCurrency: null, closedTrades: [], positionChanges: [] } });
    expect(result.sources[0].snapshot).toBeUndefined();
    const historical = manual.find(row => row.id === 'soros')!;
    const base: Ledger37HoldingSource[] = [result.sources[0], ...external.filter(row => row.id !== 'soros' && row.id !== 'gates'), historical, historical];
    const before = structuredClone(base);
    const merged = mergeScreenshotHoldingSources(base);
    expect(base).toEqual(before);
    expect(merged.filter(row => row.id === 'soros')).toHaveLength(1);
    expect(merged.filter(row => row.id === 'gates')).toHaveLength(1);
    expect(merged.filter(row => !['soros', 'gates'].includes(row.id))).toEqual(base.filter(row => !['soros', 'gates'].includes(row.id)));
    expect(merged[0]).toBe(base[0]);
    expect(mergeScreenshotHoldingSources(merged)).toEqual(merged);
    expect(fetchMock).not.toHaveBeenCalled(); expect(mocks.db).not.toHaveBeenCalled();
  });

  it('successful and failed background SEC refreshes cannot overwrite the screenshot overlay', async () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));
    vi.stubEnv('HOLDING_SOURCES_SEC_USER_AGENT', 'HoldingApp contact@example.test');
    const before = getExternalHoldingSources().filter(row => ['soros', 'gates'].includes(row.id));
    const fetchMock = vi.fn(async (url: URL) => {
      const cik = url.pathname.includes('1045810') ? '1045810' : '1067983';
      let text: string;
      if (url.hostname === 'data.sec.gov') text = JSON.stringify({ cik: Number(cik), filings: { recent: { form: ['13F-HR'], reportDate: ['2026-09-30'], filingDate: ['2026-12-01'], accessionNumber: [`${cik.padStart(10, '0')}-26-000001`], primaryDocument: ['primary.xml'] } } });
      else if (url.pathname.endsWith('index.json')) text = JSON.stringify({ directory: { item: [{ name: 'primary.xml' }, { name: 'table.xml' }] } });
      else if (url.pathname.endsWith('primary.xml')) text = `<edgarSubmission><schemaVersion>X0202</schemaVersion><headerData><submissionType>13F-HR</submissionType><filerInfo><liveTestFlag>LIVE</liveTestFlag><filer><credentials><cik>${cik}</cik></credentials></filer></filerInfo></headerData><formData><coverPage><isAmendment>false</isAmendment><reportCalendarOrQuarter>2026-09-30</reportCalendarOrQuarter><reportType>13F HOLDINGS REPORT</reportType></coverPage><summaryPage><isConfidentialOmitted>false</isConfidentialOmitted><tableEntryTotal>1</tableEntryTotal><tableValueTotal>100</tableValueTotal></summaryPage></formData></edgarSubmission>`;
      else text = '<informationTable><infoTable><nameOfIssuer>APPLE INC</nameOfIssuer><titleOfClass>COM</titleOfClass><cusip>037833100</cusip><value>100</value><shrsOrPrnAmt><sshPrnamt>1</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt></infoTable></informationTable>';
      return new Response(text, { status: 200 });
    });
    vi.stubGlobal('fetch', fetchMock);
    await refreshExternalHoldingSources();
    expect(getExternalHoldingSources().find(row => row.id === 'berkshire')).toMatchObject({ publishedAt: '2026-12-01', holdings: [{ shares: '1', weightPct: 100 }] });
    expect(fetchMock).toHaveBeenCalledTimes(8);
    expect(getExternalHoldingSources().filter(row => ['soros', 'gates'].includes(row.id))).toEqual(before);
    fetchMock.mockResolvedValue(new Response('blocked', { status: 403 }));
    await refreshExternalHoldingSources();
    expect(getExternalHoldingSources().filter(row => ['soros', 'gates'].includes(row.id))).toEqual(before);
    expect(fetchMock.mock.calls.every(([url]) => !url.pathname.includes('1029160'))).toBe(true);
  });

  it('defensively copies every screenshot object, holding and nested industry across direct and cache reads', () => {
    const expected = getScreenshotHoldingSources();
    const first = getScreenshotHoldingSources(), second = getScreenshotHoldingSources();
    for (let index = 0; index < first.length; index++) {
      expect(first[index]).not.toBe(second[index]);
      expect(first[index].holdings).not.toBe(second[index].holdings);
      expect(first[index].holdings[0]).not.toBe(second[index].holdings[0]);
      expect(first[index].snapshot).not.toBe(second[index].snapshot);
      expect(first[index].snapshot!.industries).not.toBe(second[index].snapshot!.industries);
      expect(first[index].snapshot!.industries[0]).not.toBe(second[index].snapshot!.industries[0]);
      first[index].holdings[0].shares = '999'; first[index].holdings[0].weightPct = 100;
      first[index].holdings.push({ ...first[index].holdings[0] });
      first[index].snapshot!.industries[0].name = '改动'; first[index].snapshot!.industries[0].weightPct = 100;
      first[index].snapshot!.industries.push({ name: '补齐', weightPct: 9.29 });
      first[index].snapshot!.currentMarketValueUSD = '0';
    }
    expect(getScreenshotHoldingSources()).toEqual(expected);
    expect(second).toEqual(expected);
    const cacheRead = getExternalHoldingSources();
    const soros = cacheRead.find(row => row.id === 'soros')!;
    soros.snapshot!.industries[0].weightPct = 0; soros.holdings[0].symbol = 'BAD';
    expect(getExternalHoldingSources().find(row => row.id === 'soros')).toEqual(source('soros'));
    const normalized = normalizeScreenshotHoldingSeed(screenshotSeeds[0]);
    normalized.snapshot!.industries[0].weightPct = 0; normalized.holdings[0].weightPct = 0;
    expect(screenshotSeeds[0].industries[0].weightPct).toBe(25.50);
    expect(screenshotSeeds[0].holdings[0].weightPct).toBe(20.74);
  });
});
