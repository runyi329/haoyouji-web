import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { readLedger37AiProjectOwnership } from './ledger37-ai-project-ownership';

const OWNER = { user: { id: 1 } };
const INPUT = { ledgerId: 37 };
const NOW = new Date('2026-11-28T05:00:00.000Z');
function lot(extra: any = {}) {
  return { lotId: 11, ledgerId: 37, categoryId: 90250, categoryLedgerId: 37, projectName: 'R1',
    parentId: null, accountingMode: 'stock_portfolio', symbol: '600519.SH', stockName: '离线股票',
    openedEventId: 111, openingEventId: 111, openingLedgerId: 37, openingCategoryId: 90250,
    openingSymbol: '600519.SH', openingStatus: 'active', openingType: 'buy',
    initialQuantity: '100.00000000', unitCost: '20.00000000', openingQuantity: '100.00000000', executionPrice: '20.00000000',
    openedDate: '2026-11-20', note: '离线备注', ...extra };
}
function participation(extra: any = {}) {
  return { participationId: 501, id: 501, ledgerId: 37, categoryId: 90250, lotId: 11, userId: 201,
    scopedLotId: 11, lotLedgerId: 37, lotCategoryId: 90250, categoryLedgerId: 37,
    parentId: null, accountingMode: 'stock_portfolio', lotSymbol: '600519.SH',
    openingEventId: 111, openingStatus: 'active',
    allocatedQuantity: '10.00000000', remainingQuantity: '10.00000000', entryPrice: '23.00000000',
    startDate: '2026-11-21', pauseDate: null, username: 'member201', displayName: '真实成员', name: '真实成员',
    nickname: null, avatar: null, memberType: 'real', isObservation: 0, observationEnabled: 0,
    memberUserId: 201, membershipUserId: 201, ...extra };
}
function closure(extra: any = {}) {
  return { closureId: 701, id: 701, participationId: 501, sellEventId: 901, eventId: 901,
    ledgerId: 37, categoryId: 90250, lotId: 11, userId: 201, symbol: '600519.SH',
    scopedLotId: 11, lotLedgerId: 37, lotCategoryId: 90250, categoryLedgerId: 37,
    parentId: null, accountingMode: 'stock_portfolio', lotSymbol: '600519.SH', saleEventId: 901,
    eventLedgerId: 37, eventCategoryId: 90250, eventSymbol: '600519.SH', eventType: 'reduce', eventStatus: 'active',
    saleLedgerId: 37, saleCategoryId: 90250, saleSymbol: '600519.SH', saleType: 'reduce', saleStatus: 'active',
    closedEventLedgerId: 37, closedEventCategoryId: 90250, closedEventSymbol: '600519.SH', closedEventType: 'reduce', closedEventStatus: 'active',
    quantity: '10.00000000', salePrice: '19.00000000', closedDate: '2026-11-25', actualTradedDate: '2026-11-25',
    ...extra };
}
/** Strict offline adapter. This fixture has no DB dependency, credentials, or network operations. */
function fixture() {
  const f = { actor: { ledgerId: 37, ownerId: 1, memberUserId: 1, memberRole: 'owner', memberType: 'real' },
    actors: null as any[] | null, lots: [lot()] as any[], sales: [] as any[], orphans: [] as any[], crossSales: [] as any[],
    members: [{ ledgerId: 37, userId: 201, joinedUserId: 201, memberType: 'real', historical: 0, username: 'member201', displayName: '真实成员', name: '真实成员', nickname: null, avatar: null }] as any[],
    participations: [participation()] as any[], closures: [] as any[], fail: false };
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const connection = { execute: vi.fn(async (sql: string, values: unknown[] = []) => {
    calls.push({ sql, values });
    if (!/^\s*SELECT\b/i.test(sql) || /\b(?:INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|REPLACE|COMMIT|ROLLBACK|BEGIN)\b/i.test(sql)) throw new Error('non-SELECT forbidden');
    if (f.fail) throw new Error('SQL secret: SELECT credential FROM private_db');
    if (sql.includes('FROM ledgers l')) return [f.actors ?? [f.actor]];
    const main = /\bFROM\s+(\w+)\s+(\w+)\b/i.exec(sql);
    if (main?.[1] === 'ledger_stock_lots') return [f.lots];
    if (main?.[1] === 'ledger_stock_events' && main[2] === 'opening') return [f.orphans];
    if (main?.[1] === 'ledger_stock_events' && main[2] === 'sale') return [f.crossSales];
    if (main?.[1] === 'ledger_stock_event_lot_allocations') return [f.sales];
    if (main?.[1] === 'ledger_members') return [f.members];
    if (main?.[1] === 'ledger_stock_lot_participations') return [f.participations];
    if (main?.[1] === 'ledger_stock_participation_closures') return [f.closures];
    throw new Error('unrecognized offline SELECT');
  }) };
  const read = (raw: unknown = INPUT, ctx: any = OWNER) => readLedger37AiProjectOwnership(ctx, raw, { connection, now: NOW });
  return { f, calls, connection, read };
}
async function expectInvalid(h: ReturnType<typeof fixture>) {
  let result;
  try {
    result = await h.read();
  } catch (error: any) {
    expect(error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(String(error.message)).not.toMatch(/SQL secret|credential|private_db/);
    return;
  }
  expect(result.rows.length === 0 || result.rows.some(row => row.status === 'pending')).toBe(true);
  for (const row of result.rows.filter(row => row.status === 'pending')) {
    expect(row.initialMarketValue === null || row.remainingQuantity === null).toBe(true);
  }
}

describe('ownership SELECT-only authorization', () => {
  it('has no business module imports or ensure/network calls', () => {
    const source = readFileSync(new URL('./ledger37-ai-project-ownership.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/import\s+(?!type)[^;]*['"]\.\/(?:db|routers|ledger-stock-portfolio|_core\/index)['"]/);
    expect(source).not.toMatch(/getDbConnection|ensure\w*\s*\(|fetch\s*\(|loadStockOverview/);
  });
  it.each([undefined, null, {}, { ledgerId: 38 }, { ledgerId: '37' }, { ledgerId: 37, userId: 201 }, { ledgerId: 37, canEdit: true }])('rejects strict raw schema before any SELECT: %j', async raw => {
    const h = fixture();
    await expect(readLedger37AiProjectOwnership(OWNER, raw, { connection: h.connection, now: NOW })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(h.calls).toHaveLength(0);
  });
  it.each([
    ['ordinary', { ownerId: 9, memberRole: 'member' }, OWNER],
    ['fake member owner', { ownerId: 9 }, OWNER],
    ['fake ctx owner', { ownerId: 9, memberRole: 'member' }, { user: { id: 1, role: 'owner' } }],
    ['system admin bypass', { ownerId: 9, memberRole: 'member' }, { user: { id: 1, role: 'super_admin' } }],
    ['AI admin', { memberType: 'ai', memberRole: 'admin' }, OWNER],
    ['other ledger', { ledgerId: 38 }, OWNER],
    ['mismatched actor', { memberUserId: 9 }, OWNER],
    ['view as', {}, { user: { id: 1 }, isViewingAs: true }],
    ['different real user', {}, { user: { id: 1 }, realUser: { id: 9 } }],
    ['invalid actor', {}, { user: { id: 0 } }],
  ])('rejects %s before ownership data reads', async (_name, patch, ctx) => {
    const h = fixture(); Object.assign(h.f.actor, patch);
    await expect(h.read(INPUT, ctx)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(h.calls.length).toBeLessThanOrEqual(1);
    for (const call of h.calls) expect(call.sql).toContain('FROM ledgers l');
  });
  it('accepts a real DB admin and uses only SELECT with auth first', async () => {
    const h = fixture(); h.f.actor = { ...h.f.actor, memberUserId: 2, memberRole: 'admin' };
    await expect(h.read(INPUT, { user: { id: 2, role: 'member' } })).resolves.toMatchObject({ ledgerId: 37 });
    expect(h.calls[0].sql).toContain('FROM ledgers l');
    expect(h.calls).toHaveLength(8);
    for (const call of h.calls) expect(call.sql.trim()).toMatch(/^SELECT\b/);
  });
  it('does not expose SQL/driver details', async () => {
    const h = fixture(); h.f.fail = true;
    await expect(h.read()).rejects.toMatchObject({ code: 'INTERNAL_SERVER_ERROR' });
    try { await h.read(); } catch (error: any) { expect(JSON.stringify(error)).not.toMatch(/credential|private_db|SQL secret/); expect(error.message).not.toMatch(/credential|private_db|SQL secret/); }
  });
});

describe('actual personal holdings, not whole-lot ratio inference', () => {
  it('uses personal allocated × personal entry, not current quantity, whole unit cost, market price, or ratio', async () => {
    const h = fixture(); Object.assign(h.f.participations[0], { latestPrice: '999', marketReferencePrice: '888', allocationRatio: '0.9', sharePercent: '90' });
    h.f.participations[0].allocatedQuantity = '10'; h.f.participations[0].remainingQuantity = '6';
    h.f.closures = [closure({ quantity: '4' })];
    const result = await h.read();
    expect(result.rows[0]).toMatchObject({ participationId: 501, userId: 201, lotId: 11, initialQuantity: '10', remainingQuantity: '6', buyPrice: '23', initialMarketValue: '230', closedQuantity: '4', status: 'active', lotInitialQuantity: '100' });
  });
  it('personal closed remains visible when whole lot is still active', async () => {
    const h = fixture(); h.f.participations[0].remainingQuantity = '0'; h.f.closures = [closure()];
    h.f.sales = [{ lotId: 11, ledgerId: 37, categoryId: 90250, categoryLedgerId: 37, parentId: null, accountingMode: 'stock_portfolio', soldQuantity: '10', invalidSaleCount: '0' }];
    const result = await h.read();
    expect(result.rows[0]).toMatchObject({ status: 'closed', remainingQuantity: '0', closedQuantity: '10', initialQuantity: '10', initialMarketValue: '230' });
  });
  it('retains genuine historical participation with no current membership', async () => {
    const h = fixture(); h.f.members = [{ ...h.f.members[0], historical: 1, memberType: null }]; Object.assign(h.f.participations[0], { memberType: null, memberUserId: null, membershipUserId: null, remainingQuantity: '0' }); h.f.closures = [closure()];
    const result = await h.read();
    expect(result.rows[0]).toMatchObject({ userId: 201, status: 'closed', participationId: 501 });
    expect(result.members).toContainEqual(expect.objectContaining({ userId: 201, historical: true }));
  });
  it('preserves exact 8×8 decimal product, above Number safe integer precision', async () => {
    const h = fixture(); const quantity = '9007199254740993.99999999';
    Object.assign(h.f.lots[0], { initialQuantity: quantity, openingQuantity: quantity });
    Object.assign(h.f.participations[0], { allocatedQuantity: quantity, remainingQuantity: quantity, entryPrice: '0.00000001' });
    const result = await h.read();
    expect(result.rows[0].initialMarketValue).toBe('90071992.5474099399999999');
    expect(result.rows[0].initialQuantity).toBe(quantity);
  });
  it('fallback start date uses lot opening and pause does not create a sell/closed status', async () => {
    const h = fixture(); Object.assign(h.f.participations[0], { startDate: null, pauseDate: '2026-11-25' });
    const result = await h.read();
    expect(result.rows[0]).toMatchObject({ openedDate: '2026-11-20', pauseDate: '2026-11-25', remainingQuantity: '10', closedQuantity: '0' });
    expect(result.rows[0].status).not.toBe('closed');
  });
  it('future starts do not become current active holdings', async () => {
    const h = fixture(); h.f.participations[0].startDate = '2099-01-01';
    const result = await h.read(); expect(result.rows[0].status).toBe('pending');
  });
  it('ignores voided historical closure quantities', async () => {
    const h = fixture(); h.f.closures = [closure({ eventStatus: 'voided', saleStatus: 'voided', closedEventStatus: 'voided' })];
    const result = await h.read(); expect(result.rows[0]).toMatchObject({ closedQuantity: '0', remainingQuantity: '10', status: 'active' });
  });
  it('inactive closed event does not contribute closure quantity', async () => {
    const h = fixture(); h.f.closures = [closure({ saleStatus: 'closed' })];
    expect((await h.read()).rows[0]).toMatchObject({ closedQuantity: '0', status: 'active' });
  });
  it('observation source is never read or inferred as a real personal holding', async () => {
    const h = fixture(); h.f.participations = []; const result = await h.read();
    expect(result.rows).toEqual([]);
    const sql = h.calls.map(call => call.sql).join('\n');
    expect(sql).not.toContain('FROM ledger_stock_lot_observations');
    expect(sql).toContain("lm.member_type = 'real'");
    expect(sql).toContain('NOT EXISTS (SELECT 1 FROM ledger_members');
  });
  it('stored zero allocated/remaining has no historical sell and contributes no fake row', async () => {
    const h = fixture(); Object.assign(h.f.participations[0], { allocatedQuantity: '0', remainingQuantity: '0' });
    expect((await h.read()).rows).toEqual([]);
  });
});

describe('ownership evidence fails closed instead of inventing zero', () => {
  it.each([
    { allocatedQuantity: null }, { allocatedQuantity: 'NaN' }, { allocatedQuantity: '-1' },
    { remainingQuantity: '-1' }, { remainingQuantity: '11' }, { entryPrice: null }, { entryPrice: '1e2' },
    { allocatedQuantity: '101', remainingQuantity: '101' }, { remainingQuantity: '6' },
    { ledgerId: 38 }, { categoryId: 999 }, { lotId: 999 },
  ])('rejects or marks pending invalid personal data %j', async patch => {
    const h = fixture(); Object.assign(h.f.participations[0], patch); await expectInvalid(h);
  });
  it('duplicate participation IDs cannot multiply holdings', async () => {
    const h = fixture(); h.f.participations.push({ ...h.f.participations[0] }); await expectInvalid(h);
  });
  it('duplicate user-lot mappings cannot silently merge', async () => {
    const h = fixture(); h.f.participations.push({ ...h.f.participations[0], id: 502, participationId: 502 }); await expectInvalid(h);
  });
  it('sum of different real members cannot exceed the same physical lot', async () => {
    const h = fixture(); h.f.members.push({ ...h.f.members[0], userId: 202, joinedUserId: 202 });
    Object.assign(h.f.participations[0], { allocatedQuantity: '60', remainingQuantity: '60' });
    h.f.participations.push(participation({ participationId: 502, id: 502, userId: 202, allocatedQuantity: '60', remainingQuantity: '60' }));
    await expectInvalid(h);
  });
  it('participation lot symbol must agree with independently verified original lot', async () => {
    const h = fixture(); h.f.participations[0].lotSymbol = 'AAPL'; await expectInvalid(h);
  });
  it('closure userId mismatch cannot settle a different user', async () => {
    const h = fixture(); h.f.participations[0].remainingQuantity = '0'; h.f.closures = [closure({ userId: 202 })]; await expectInvalid(h);
  });
  it('duplicate closure primary keys cannot multiply sold quantity', async () => {
    const h = fixture(); h.f.participations[0].remainingQuantity = '0'; h.f.closures = [closure(), closure()]; await expectInvalid(h);
  });
  it('future or malformed personal date remains pending rather than a today fallback', async () => {
    const h = fixture(); h.f.participations[0].startDate = 'invalid'; await expectInvalid(h);
  });
  it.each([
    { eventLedgerId: 38, saleLedgerId: 38, closedEventLedgerId: 38 },
    { eventCategoryId: 999, saleCategoryId: 999, closedEventCategoryId: 999 },
    { eventSymbol: 'AAPL', saleSymbol: 'AAPL', closedEventSymbol: 'AAPL' },
    { eventType: 'buy', saleType: 'buy', closedEventType: 'buy' },
  ])('active closure cross-scope/type mismatch cannot become valid: %j', async patch => {
    const h = fixture(); h.f.participations[0].remainingQuantity = '0'; h.f.closures = [closure(patch)]; await expectInvalid(h);
  });
});
