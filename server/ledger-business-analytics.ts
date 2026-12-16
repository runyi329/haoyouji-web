import { and, eq, gte, lte, inArray, isNull, sql } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { getLedgerDb } from './db';
import { ledgers, ledgerMembers, ledgerCategories, ledgerRecords, users } from '../drizzle/schema';
import { aggregateBusinessAnalytics, validDate, daysInclusive, type AnalyticsRecordInput } from '../shared/ledger-business-analytics';

const MAX_RECORDS = 10000;
const MAX_LEDGERS = 8;
function voucherPresent(images: unknown, imageUrl: unknown): boolean {
  if (typeof imageUrl === 'string' && imageUrl.trim()) return true;
  if (Array.isArray(images)) return images.some(url => typeof url === 'string' && url.trim());
  if (typeof images !== 'string') return false;
  try { const value = JSON.parse(images); return Array.isArray(value) ? value.some(url => typeof url === 'string' && url.trim()) : Boolean(value); }
  catch { return images.trim() !== '' && images.trim() !== '[]'; }
}
export type BusinessAnalyticsRequest = { userId: number; ledgerIds: number[]; startDate: string; endDate: string; previousStartDate: string; previousEndDate: string };
/** Only explicitly supported ordinary business ledgers, never special investment/AJ books. */
export async function getBusinessAnalytics(input: BusinessAnalyticsRequest) {
  const { startDate, endDate, previousStartDate, previousEndDate } = input;
  if (![startDate, endDate, previousStartDate, previousEndDate].every(validDate) || startDate > endDate || previousStartDate > previousEndDate) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: '统计日期无效' });
  }
  const duration = daysInclusive(startDate, endDate);
  if (duration < 1 || duration > 366 || duration !== daysInclusive(previousStartDate, previousEndDate) || previousEndDate !== addOneDayBefore(startDate)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: '统计周期无效，最长一年' });
  }
  const requested = Array.from(new Set(input.ledgerIds.filter(id => Number.isSafeInteger(id) && id > 0))).slice(0, MAX_LEDGERS);
  const empty = aggregateBusinessAnalytics({ startDate, endDate, previousStartDate, previousEndDate, records: [], ledgers: [] });
  const scope = { totalRecordCount: 0, pendingExcludedCount: 0, ownViewLedgerCount: 0, isPartialView: false, maxRecords: MAX_RECORDS, excludedLedgerCount: 0 };
  if (!requested.length) return { ...empty, range: { startDate, endDate, previousStartDate, previousEndDate }, scope };
  const db = await getLedgerDb();
  if (!db) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: '账本服务暂不可用' });
  const memberships = await db.select({ ledgerId: ledgerMembers.ledgerId, permissionView: ledgerMembers.permissionView }).from(ledgerMembers).where(and(eq(ledgerMembers.userId, input.userId), inArray(ledgerMembers.ledgerId, requested)));
  const readable = memberships.filter(m => m.permissionView !== 'none');
  if (!readable.length) return { ...empty, range: { startDate, endDate, previousStartDate, previousEndDate }, scope: { ...scope, excludedLedgerCount: requested.length } };
  const ids = readable.map(m => m.ledgerId);
  const books = await db.select({ id: ledgers.id, name: ledgers.name }).from(ledgers).where(and(inArray(ledgers.id, ids), eq(ledgers.type, 'business'), eq(ledgers.isArchived, 0)));
  if (!books.length) return { ...empty, range: { startDate, endDate, previousStartDate, previousEndDate }, scope: { ...scope, excludedLedgerCount: requested.length } };
  const allowedIds = books.map(b => b.id);
  const permissionById = new Map(readable.map(m => [m.ledgerId, m.permissionView]));
  scope.ownViewLedgerCount = books.filter(b => permissionById.get(b.id) === 'own').length;
  scope.isPartialView = scope.ownViewLedgerCount > 0;
  scope.excludedLedgerCount = requested.length - books.length;
  const conditions = allowedIds.map(id => {
    return and(eq(ledgerRecords.ledgerId, id), permissionById.get(id) === 'own' ? eq(ledgerRecords.createdBy, input.userId) : sql`1=1`);
  });
  const scopeCondition = sql.join(conditions.map(condition => sql`(${condition})`), sql` OR `);
  const dateCondition = sql`${ledgerRecords.recordDate} >= ${previousStartDate} AND ${ledgerRecords.recordDate} <= ${endDate}`;
  const where = and(isNull(ledgerRecords.deletedAt), scopeCondition, dateCondition);
  // Guard at the database level before transporting any potentially large dataset.
  const counts = await db.select({ count: sql<number>`COUNT(*)` }).from(ledgerRecords).where(where);
  const total = Number(counts[0]?.count || 0);
  if (total > MAX_RECORDS) throw new TRPCError({ code: 'BAD_REQUEST', message: `所选账本共 ${total} 笔，数据超过1万笔，请缩短周期或减少对比账本` });
  const [rows, categories, memberRows] = await Promise.all([
    db.select({ id: ledgerRecords.id, ledgerId: ledgerRecords.ledgerId, date: ledgerRecords.recordDate, type: ledgerRecords.type, amount: ledgerRecords.amount, categoryId: ledgerRecords.categoryId, createdBy: ledgerRecords.createdBy, images: ledgerRecords.images, imageUrl: ledgerRecords.imageUrl, pendingType: ledgerRecords.pendingType, pendingIncludeStats: ledgerRecords.pendingIncludeStats }).from(ledgerRecords).where(where).limit(MAX_RECORDS + 1),
    db.select({ id: ledgerCategories.id, name: ledgerCategories.name }).from(ledgerCategories).where(inArray(ledgerCategories.ledgerId, allowedIds)),
    db.select({ userId: ledgerMembers.userId, nickname: ledgerMembers.nickname, username: users.username }).from(ledgerMembers).leftJoin(users, eq(ledgerMembers.userId, users.id)).where(and(inArray(ledgerMembers.ledgerId, allowedIds), eq(ledgerMembers.memberType, 'real'))),
  ]);
  if (rows.length > MAX_RECORDS) throw new TRPCError({ code: 'BAD_REQUEST', message: '所选周期数据超过1万笔，请缩短周期或减少对比账本' });
  const categoryNames = new Map(categories.map(c => [c.id, c.name]));
  const memberNames = new Map<number, string>();
  for (const member of memberRows) if (!memberNames.has(member.userId)) memberNames.set(member.userId, member.nickname || member.username || '未命名成员');
  const records: AnalyticsRecordInput[] = [];
  for (const row of rows) {
    if (row.type === 'transfer') continue;
    const pendingExcluded = Boolean(row.pendingType) && Number(row.pendingIncludeStats) === 0;
    records.push({ id: row.id, ledgerId: row.ledgerId, date: row.date, type: row.type, amount: Number(row.amount || 0), categoryId: row.categoryId, categoryName: row.categoryId ? categoryNames.get(row.categoryId) || '未分类' : '未分类', createdBy: row.createdBy, creatorName: memberNames.get(row.createdBy) || '未命名成员', hasVoucher: voucherPresent(row.images, row.imageUrl), pendingExcluded, description: row.categoryId ? categoryNames.get(row.categoryId) || '未分类' : '未分类' });
  }
  scope.totalRecordCount = records.filter(r => !r.pendingExcluded).length;
  scope.pendingExcludedCount = records.filter(r => r.pendingExcluded).length;
  return { ...aggregateBusinessAnalytics({ records, ledgers: books, startDate, endDate, previousStartDate, previousEndDate }), range: { startDate, endDate, previousStartDate, previousEndDate }, scope };
}
function addOneDayBefore(value: string): string { const date = new Date(`${value}T00:00:00Z`); date.setUTCDate(date.getUTCDate() - 1); return date.toISOString().slice(0, 10); }
