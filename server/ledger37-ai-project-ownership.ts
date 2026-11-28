import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import type { Ledger37Actor } from './ledger37-calendar-recorder';
import { readLedger37AiProjectStats } from './ledger37-ai-project-stats';
import { attachLedger37AiOwnershipPnl, type Ledger37OwnershipPnlDependencies } from './ledger37-ai-ownership-pnl';
import type { Ledger37AiProjectStatsRow } from '../shared/ledger37-ai-project-stats';
import { parsePortfolioInstrument } from '../shared/portfolio-instruments';
import type {
  Ledger37AiProjectOwnerMember, Ledger37AiProjectOwnershipResult, Ledger37AiProjectOwnershipRow,
} from '../shared/ledger37-ai-project-ownership';

export const ledger37AiProjectOwnershipSchema = z.object({ ledgerId: z.literal(37) }).strict();
export type Ledger37AiProjectOwnershipDependencies = Ledger37OwnershipPnlDependencies & { includePnl?: boolean };
const ERROR = 'R1个人持仓统计暂不可读取，请稍后重试';
const PENDING = '个人分配、成交数量或开始日期待核验；初始市值及合计可能不完整';
const ZERO = BigInt(0);
const SCALE = BigInt('100000000');
function invalid(): never { throw new Error('invalid ownership evidence'); }
function generic(): never { throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: ERROR }); }
function id(raw: unknown): number {
  if ((typeof raw !== 'number' && typeof raw !== 'string') || (typeof raw === 'string' && !/^\d+$/.test(raw))) return invalid();
  const value = Number(raw);
  return Number.isSafeInteger(value) && value > 0 ? value : invalid();
}
/** DECIMAL(24,8)/(20,8) must be text, never a lossy driver's Number. */
function decimal(raw: unknown, integerDigits: number): bigint | null {
  if (typeof raw !== 'string' || raw.length > integerDigits + 9) return null;
  const match = /^(\d+)(?:\.(\d{1,8}))?$/.exec(raw);
  if (!match || match[1].replace(/^0+/, '').length > integerDigits) return null;
  return BigInt(match[1]) * SCALE + BigInt((match[2] ?? '').padEnd(8, '0'));
}
function text(units: bigint, scale = SCALE, digits = 8): string {
  const fraction = String(units % scale).padStart(digits, '0').replace(/0+$/, '');
  return `${units / scale}${fraction ? `.${fraction}` : ''}`;
}
function nullableText(raw: unknown): string | null {
  if (raw == null) return null;
  return typeof raw === 'string' ? raw : invalid();
}
function date(raw: unknown): string | null {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const value = new Date(`${raw}T00:00:00.000Z`);
  return Number.isFinite(value.getTime()) && value.toISOString().slice(0, 10) === raw ? raw : null;
}
async function select(connection: any, sql: string): Promise<any[]> {
  const [rows] = await connection.execute(sql, []);
  return Array.isArray(rows) ? rows : invalid();
}
function scope(raw: any): void {
  if (id(raw.ledgerId) !== 37 || id(raw.lotLedgerId) !== 37 || id(raw.categoryLedgerId) !== 37
    || id(raw.scopedLotId) !== id(raw.lotId) || id(raw.lotCategoryId) !== id(raw.categoryId)
    || raw.parentId !== null || raw.accountingMode !== 'stock_portfolio') return invalid();
}
type Closures = { quantity: bigint; closedDate: string | null; verified: boolean };

/**
 * SELECT-only service for ledger.adminGetLedger37AiProjectOwnership. The caller injects the
 * connection; no DB module, migrations, writes, quotes, profit or liquidation dependencies.
 * Five original-statistics SELECTs authorize and validate lots, followed by three batch SELECTs.
 */
export async function readLedger37AiProjectOwnership(
  ctx: Ledger37Actor, raw: unknown, deps: Ledger37AiProjectOwnershipDependencies,
): Promise<Ledger37AiProjectOwnershipResult> {
  if (!ledger37AiProjectOwnershipSchema.safeParse(raw).success) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: '无效的37号AI项目个人持仓统计输入' });
  }
  let stats;
  try {
    stats = await readLedger37AiProjectStats(ctx, { ledgerId: 37 }, deps);
  } catch (error) {
    // The original reader only emits its own real authorization FORBIDDEN, never a driver's.
    if (error instanceof TRPCError && error.code === 'FORBIDDEN') throw error;
    return generic();
  }
  try {
    const now = deps.now ?? new Date();
    const checkedAt = now.toISOString();
    const today = new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const memberRecords = await select(deps.connection, `SELECT lm.ledgerId AS ledgerId,
      lm.userId, lm.member_type AS memberType, u.id AS joinedUserId,
      u.username, u.name AS displayName, u.avatar, 0 AS historical
      FROM ledger_members lm INNER JOIN users u ON u.id = lm.userId
      WHERE lm.ledgerId = 37 AND lm.member_type = 'real'
      UNION ALL
      SELECT DISTINCT p.ledger_id AS ledgerId, p.user_id AS userId, NULL AS memberType,
      u.id AS joinedUserId, u.username, u.name AS displayName, u.avatar, 1 AS historical
      FROM ledger_stock_lot_participations p
      INNER JOIN ledger_stock_lots l ON l.id = p.lot_id AND l.ledger_id = 37 AND l.category_id = p.category_id
      INNER JOIN ledger_categories c ON c.id = p.category_id AND c.ledgerId = 37
      LEFT JOIN ledger_stock_events opening ON opening.id = l.opened_event_id
        AND opening.ledger_id = 37 AND opening.category_id = p.category_id AND opening.symbol = l.symbol
      LEFT JOIN users u ON u.id = p.user_id
      WHERE p.ledger_id = 37 AND c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'
        AND (opening.id IS NULL OR opening.status = 'active') AND p.allocated_quantity > 0
        AND NOT EXISTS (SELECT 1 FROM ledger_members lm WHERE lm.ledgerId = 37 AND lm.userId = p.user_id)
      ORDER BY userId ASC`);
    const members: Ledger37AiProjectOwnerMember[] = [];
    const memberIds = new Set<number>();
    for (const member of memberRecords) {
      const userId = id(member.userId);
      const historical = member.historical === 1 || member.historical === '1';
      if (id(member.ledgerId) !== 37 || memberIds.has(userId)
        || (!historical && member.memberType !== 'real')
        || (member.joinedUserId != null && id(member.joinedUserId) !== userId)
        || (!historical && member.joinedUserId == null)) return invalid();
      memberIds.add(userId);
      const username = nullableText(member.username) ?? '';
      const name = nullableText(member.displayName);
      members.push({ userId, username, displayName: name?.trim() || username || `历史用户 No.${userId}`,
        avatar: nullableText(member.avatar), ...(historical ? { historical: true } : {}) });
    }
    // LEFT JOIN preserves missing/cross-scope links for explicit rejection, rather than dropping allocations.
    // A valid unrelated non-root/non-stock category is outside the original reader's scope.
    const participations = await select(deps.connection, `SELECT p.id AS participationId,
      p.ledger_id AS ledgerId, p.category_id AS categoryId, p.lot_id AS lotId, p.user_id AS userId,
      CAST(p.allocated_quantity AS CHAR) AS allocatedQuantity,
      CAST(p.remaining_quantity AS CHAR) AS remainingQuantity, CAST(p.entry_price AS CHAR) AS entryPrice,
      DATE_FORMAT(p.start_date, '%Y-%m-%d') AS startDate,
      DATE_FORMAT(p.pause_date, '%Y-%m-%d') AS pauseDate,
      l.id AS scopedLotId, l.ledger_id AS lotLedgerId, l.category_id AS lotCategoryId, l.symbol AS lotSymbol,
      c.ledgerId AS categoryLedgerId, c.parentId, c.accounting_mode AS accountingMode,
      opening.id AS openingEventId, opening.status AS openingStatus
      FROM ledger_stock_lot_participations p
      LEFT JOIN ledger_stock_lots l ON l.id = p.lot_id AND l.ledger_id = 37 AND l.category_id = p.category_id
      LEFT JOIN ledger_categories c ON c.id = p.category_id AND c.ledgerId = 37
      LEFT JOIN ledger_stock_events opening ON opening.id = l.opened_event_id
        AND opening.ledger_id = 37 AND opening.category_id = p.category_id AND opening.symbol = l.symbol
      WHERE p.ledger_id = 37
        AND (c.id IS NULL OR (c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'))
        AND (opening.id IS NULL OR opening.status = 'active')
        AND (EXISTS (SELECT 1 FROM ledger_members lm WHERE lm.ledgerId = 37 AND lm.userId = p.user_id AND lm.member_type = 'real')
          OR NOT EXISTS (SELECT 1 FROM ledger_members lm WHERE lm.ledgerId = 37 AND lm.userId = p.user_id))
      ORDER BY p.category_id ASC, p.lot_id ASC, p.user_id ASC, p.id ASC`);
    const lotMap = new Map<number, Ledger37AiProjectStatsRow>();
    for (const lot of stats.rows) {
      if (lotMap.has(lot.lotId)) return invalid();
      lotMap.set(lot.lotId, lot);
    }
    const participationMap = new Map<number, any>();
    const userLots = new Set<string>();
    const allocatedByLot = new Map<number, bigint>();
    for (const p of participations) {
      scope(p);
      const participationId = id(p.participationId), userId = id(p.userId), lotId = id(p.lotId);
      const key = `${userId}:${lotId}`;
      if (participationMap.has(participationId) || userLots.has(key)) return invalid();
      const lot = lotMap.get(lotId);
      // Defensive exclusion matches the original reader if a fake/driver bypasses the WHERE.
      if (p.openingEventId != null && ['voided', 'closed'].includes(p.openingStatus)) continue;
      if (!lot || lot.categoryId !== id(p.categoryId)) return invalid();
      if (typeof p.lotSymbol !== 'string' || (parsePortfolioInstrument(p.lotSymbol)?.symbol ?? p.lotSymbol) !== lot.symbol) return invalid();
      const allocated = decimal(p.allocatedQuantity, 16);
      if (allocated !== ZERO && !memberIds.has(userId)) return invalid();
      if (allocated !== null) allocatedByLot.set(lotId, (allocatedByLot.get(lotId) ?? ZERO) + allocated);
      participationMap.set(participationId, p);
      userLots.add(key);
    }
    // Check original physical capacity after batching; never invent extra shares or clamp allocations.
    for (const [lotId, allocated] of Array.from(allocatedByLot.entries())) {
      const original = decimal(lotMap.get(lotId)!.initialQuantity, 16);
      if (original !== null && allocated > original) return invalid();
    }
    const closureRecords = await select(deps.connection, `SELECT closure.id AS closureId,
      closure.participation_id AS participationId, closure.sell_event_id AS sellEventId,
      CAST(closure.quantity AS CHAR) AS quantity, CAST(closure.sale_price AS CHAR) AS salePrice,
      p.ledger_id AS ledgerId, p.category_id AS categoryId, p.lot_id AS lotId, p.user_id AS userId,
      l.id AS scopedLotId, l.ledger_id AS lotLedgerId, l.category_id AS lotCategoryId, l.symbol AS lotSymbol,
      c.ledgerId AS categoryLedgerId, c.parentId, c.accounting_mode AS accountingMode,
      sale.id AS saleEventId, sale.ledger_id AS saleLedgerId, sale.category_id AS saleCategoryId,
      sale.symbol AS saleSymbol, sale.status AS saleStatus, sale.event_type AS saleType,
      DATE_FORMAT(sale.actual_traded_at, '%Y-%m-%d') AS closedDate
      FROM ledger_stock_participation_closures closure
      INNER JOIN ledger_stock_lot_participations p ON p.id = closure.participation_id AND p.ledger_id = 37
      LEFT JOIN ledger_stock_lots l ON l.id = p.lot_id AND l.ledger_id = 37 AND l.category_id = p.category_id
      LEFT JOIN ledger_categories c ON c.id = p.category_id AND c.ledgerId = 37
      LEFT JOIN ledger_stock_events opening ON opening.id = l.opened_event_id
        AND opening.ledger_id = 37 AND opening.category_id = p.category_id AND opening.symbol = l.symbol
      LEFT JOIN ledger_stock_events sale ON sale.id = closure.sell_event_id AND sale.ledger_id = 37
        AND sale.category_id = p.category_id AND sale.symbol = l.symbol
      WHERE p.ledger_id = 37
        AND (c.id IS NULL OR (c.parentId IS NULL AND c.accounting_mode = 'stock_portfolio'))
        AND (opening.id IS NULL OR opening.status = 'active')
        AND (EXISTS (SELECT 1 FROM ledger_members lm WHERE lm.ledgerId = 37 AND lm.userId = p.user_id AND lm.member_type = 'real')
          OR NOT EXISTS (SELECT 1 FROM ledger_members lm WHERE lm.ledgerId = 37 AND lm.userId = p.user_id))
      ORDER BY closure.participation_id ASC, closure.id ASC`);
    const closures = new Map<number, Closures>();
    const closureIds = new Set<number>(), closureEvents = new Set<string>();
    for (const c of closureRecords) {
      scope(c);
      const closureId = id(c.closureId), participationId = id(c.participationId), eventId = id(c.sellEventId);
      const key = `${participationId}:${eventId}`, p = participationMap.get(participationId);
      if (closureIds.has(closureId) || closureEvents.has(key) || !p || id(p.lotId) !== id(c.lotId)
        || id(p.categoryId) !== id(c.categoryId) || id(p.userId) !== id(c.userId)) return invalid();
      if (c.lotSymbol !== p.lotSymbol) return invalid();
      closureIds.add(closureId); closureEvents.add(key);
      const state = closures.get(participationId) ?? { quantity: ZERO, closedDate: null, verified: true };
      closures.set(participationId, state);
      // Missing/cross-linked events cannot be treated as an inactive sale or as zero.
      const linked = c.saleEventId != null && id(c.saleEventId) === eventId
        && id(c.saleLedgerId) === 37 && id(c.saleCategoryId) === id(p.categoryId) && c.saleSymbol === p.lotSymbol;
      if (!linked) { state.verified = false; continue; }
      if (['voided', 'closed'].includes(c.saleStatus)) continue;
      const quantity = decimal(c.quantity, 16), price = decimal(c.salePrice, 12), closedDate = date(c.closedDate);
      if (c.saleStatus !== 'active' || !['sell', 'reduce'].includes(c.saleType)
        || quantity === null || quantity <= ZERO || price === null || price <= ZERO || closedDate === null) {
        state.verified = false; continue;
      }
      state.quantity += quantity;
      if (state.closedDate === null || closedDate > state.closedDate) state.closedDate = closedDate;
    }
    const rows: Ledger37AiProjectOwnershipRow[] = [];
    for (const p of Array.from(participationMap.values())) {
      const participationId = id(p.participationId), lot = lotMap.get(id(p.lotId))!;
      const allocated = decimal(p.allocatedQuantity, 16), remaining = decimal(p.remainingQuantity, 16);
      const price = decimal(p.entryPrice, 12);
      const closure = closures.get(participationId) ?? { quantity: ZERO, closedDate: null, verified: true };
      // A stored zero allocation is hidden only if its remaining/active closures also genuinely equal zero.
      if (allocated === ZERO) {
        if (remaining !== ZERO || !closure.verified || closure.quantity !== ZERO) return invalid();
        continue;
      }
      const startDate = date(p.startDate), pauseDate = date(p.pauseDate);
      const openedDate = p.startDate == null ? lot.openedDate : startDate;
      const datesVerified = (p.startDate == null || startDate !== null) && (p.pauseDate == null || pauseDate !== null)
        && openedDate !== null && openedDate <= today;
      const quantityVerified = allocated !== null && allocated > ZERO;
      const remainingVerified = quantityVerified && remaining !== null && remaining <= allocated!;
      const conserved = remainingVerified && closure.verified && remaining! + closure.quantity === allocated;
      const ready = lot.status !== 'pending' && datesVerified && conserved && price !== null && price > ZERO;
      rows.push({ ...lot, participationId, userId: id(p.userId), startDate, pauseDate,
        lotInitialQuantity: lot.initialQuantity, lotOpenedDate: lot.openedDate, openedDate,
        initialQuantity: quantityVerified ? text(allocated!) : null,
        buyPrice: price !== null && price > ZERO ? text(price) : null,
        remainingQuantity: conserved ? text(remaining!) : null,
        closedQuantity: closure.verified ? text(closure.quantity) : null,
        closedDate: closure.verified ? closure.closedDate : null,
        initialMarketValue: ready ? text(allocated! * price!, SCALE * SCALE, 16) : null,
        status: ready ? remaining === ZERO ? 'closed' : 'active' : 'pending',
        notice: ready ? null : PENDING });
    }
    const result: Ledger37AiProjectOwnershipResult = { ledgerId: 37, checkedAt, members, rows,
      ...(deps.includePnl ? { stockRows: stats.rows.map(row => ({ ...row })) } : {}) };
    return deps.includePnl ? await attachLedger37AiOwnershipPnl(result, deps) : result;
  } catch {
    return generic();
  }
}
