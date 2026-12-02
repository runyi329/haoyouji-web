import { CRYPTO_PORTFOLIO_POLICY_VERSION, getCryptoPortfolioEffectiveDate,
  latestCryptoPortfolioSnapshotDate, parsePortfolioTradeTime,
  getCryptoPortfolioTradeSettlementDate } from '../shared/crypto-portfolio-policy';
import { isCryptoPortfolioSymbol } from '../shared/portfolio-instruments';
import { isStockSessionDate, shiftStockSessionDate } from '../shared/stock-market-session';

export const CRYPTO_ALLOCATION_HISTORY_PENDING = '15:05快照尚未完成，暂不能修改已有分配，请待快照完成后重试';
const reject = (): never => { throw new Error(CRYPTO_ALLOCATION_HISTORY_PENDING); };
const missingTable = (error: any) => error?.code === 'ER_NO_SUCH_TABLE' || error?.errno === 1146;

type WriteScope = { ledgerId: number; categoryId: number; lotId: number; symbol: string; hasExistingConfiguration?: boolean;
  requestedStartDate?: string | null; previousStartDate?: string | null; targetUserId?: number };
const record = (value: any): boolean => !!value && typeof value === 'object' && !Array.isArray(value);
function savedProof(row: any, scope: WriteScope, latest: string): boolean {
  if (Number(row.ledger_id) !== scope.ledgerId || Number(row.category_id) !== scope.categoryId
    || row.policy_version !== CRYPTO_PORTFOLIO_POLICY_VERSION || !isStockSessionDate(row.snapshot_date)
    || !isStockSessionDate(row.activation_date) || row.activation_date > row.snapshot_date || row.snapshot_date > latest) return false;
  let payload: any;
  try { payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload; } catch { return false; }
  const snapshot = (value: any) => record(value) && value.ready === true && value.snapshotDate === row.snapshot_date
    && value.policyVersion === CRYPTO_PORTFOLIO_POLICY_VERSION;
  return record(payload) && payload.ledgerId === scope.ledgerId && payload.categoryId === scope.categoryId
    && payload.policyVersion === row.policy_version && payload.snapshotDate === row.snapshot_date
    && payload.activationDate === row.activation_date && payload.total?.scope === 'tag-total' && snapshot(payload.total)
    && record(payload.members) && record(payload.observations)
    && Object.values(payload.members).every(snapshot) && Object.values(payload.observations).every(snapshot);
}

/**
 * Call only inside the existing lot-lock transaction, before the first write. SELECT only.
 * Returns a recheck for immediately before commit: if an awaited write straddles 15:05,
 * missing newly-due evidence aborts/rolls back the entire existing transaction.
 * No caller-provided clock, automatic table creation, history writes or lookback limit.
 */
export async function guardCryptoPortfolioAllocationWrite(conn: any, scope: WriteScope): Promise<() => Promise<void>> {
  if (scope.ledgerId !== 37) reject();
  // A stock target in a mixed tag is not one of the crypto activation sources.
  // Derive its earliest affected cutoff from immutable opening/registration evidence,
  // never from an editable member startDate or the mere existence of a zero row.
  const [targets] = await conn.execute(`SELECT l.id,l.ledger_id,l.category_id,l.symbol,
    DATE_FORMAT(l.opened_at,'%Y-%m-%d %H:%i:%s') AS opened_at,
    DATE_FORMAT(e.settlement_effective_date,'%Y-%m-%d') AS effective_date,
    DATE_FORMAT(e.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at,
    DATE_FORMAT(e.server_registered_at,'%Y-%m-%d %H:%i:%s') AS registered_at
    FROM ledger_stock_lots l INNER JOIN ledger_stock_events e ON e.id=l.opened_event_id
      AND e.ledger_id=l.ledger_id AND e.category_id=l.category_id AND e.status='active'
    WHERE l.id=? AND l.ledger_id=? AND l.category_id=?`, [scope.lotId, scope.ledgerId, scope.categoryId]);
  const target = targets[0];
  if (!target || Number(target.id) !== scope.lotId || Number(target.ledger_id) !== scope.ledgerId
    || Number(target.category_id) !== scope.categoryId || target.symbol !== scope.symbol) reject();
  let targetEffective = '';
  try {
    if (parsePortfolioTradeTime(target.opened_at).getTime() !== parsePortfolioTradeTime(target.actual_traded_at).getTime()) reject();
    targetEffective = getCryptoPortfolioEffectiveDate(target.actual_traded_at, target.registered_at);
    if (isCryptoPortfolioSymbol(scope.symbol) && target.effective_date !== targetEffective) reject();
  } catch { reject(); }
  const [sources] = await conn.execute(`SELECT l.id,l.ledger_id,l.category_id,l.symbol,
    DATE_FORMAT(e.settlement_effective_date,'%Y-%m-%d') AS effective_date,
    DATE_FORMAT(e.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS actual_traded_at,
    DATE_FORMAT(e.server_registered_at,'%Y-%m-%d %H:%i:%s') AS registered_at
    FROM ledger_stock_lots l INNER JOIN ledger_stock_events e ON e.id=l.opened_event_id
      AND e.ledger_id=l.ledger_id AND e.category_id=l.category_id AND e.status='active'
    WHERE l.ledger_id=? AND l.category_id=? AND l.symbol LIKE 'CRYPTO:%-USDT'`, [scope.ledgerId, scope.categoryId]);
  const sourceDates: string[] = [];
  for (const row of sources) {
    if (Number(row.ledger_id) !== scope.ledgerId || Number(row.category_id) !== scope.categoryId
      || !isCryptoPortfolioSymbol(row.symbol) || !isStockSessionDate(row.effective_date)) reject();
    try { if (row.effective_date !== getCryptoPortfolioEffectiveDate(row.actual_traded_at, row.registered_at)) reject(); }
    catch { reject(); }
    sourceDates.push(row.effective_date);
  }
  // A missing/malformed source for a crypto target is never evidence of a stock-only tag.
  if (isCryptoPortfolioSymbol(scope.symbol) && !sources.some((row: any) => Number(row.id) === scope.lotId && row.symbol === scope.symbol)) reject();
  let checkedLatest: string | null = null;
  const check = async () => {
    while (true) {
      const latest = latestCryptoPortfolioSnapshotDate(new Date());
      if (latest === checkedLatest) return;
      let saved: any[];
      try {
        // Qualify the indexed DATE column: the formatted alias would filesort the wide JSON payload.
        [saved] = await conn.execute(`SELECT ledger_id,category_id,policy_version,
          DATE_FORMAT(snapshot_date,'%Y-%m-%d') AS snapshot_date,
          DATE_FORMAT(activation_date,'%Y-%m-%d') AS activation_date,payload
          FROM ledger_crypto_portfolio_daily_snapshots
          WHERE ledger_id=? AND category_id=? AND policy_version=? AND snapshot_date<=?
          ORDER BY ledger_crypto_portfolio_daily_snapshots.snapshot_date ASC`, [scope.ledgerId, scope.categoryId, CRYPTO_PORTFOLIO_POLICY_VERSION, latest]);
      } catch (error) {
        // No table means no published day to overwrite. Normal current allocation
        // remains available; this guard never creates/backfills historical evidence.
        if (!missingTable(error)) throw error;
        saved = [];
      }
      if (saved.some(row => !savedProof(row, scope, latest))) reject();
      const dates = [...sourceDates, ...saved.map(row => row.activation_date)].sort();
      const activation = dates[0];
      // Today's first OR supplemental allocation (including default zero rows)
      // cannot affect older publications. Neither unrelated holes nor tag-wide
      // activation establishes historical membership for this target lot.
      const hasSealedTargetDay = saved.some(row => {
        if (row.snapshot_date < targetEffective) return false;
        const payload = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload;
        const history = payload.historyEvidence;
        // Legacy payloads cannot prove this member was absent: remain conservative.
        if (!scope.targetUserId || history?.version !== 1 || !Array.isArray(history.participations)
          || !Array.isArray(history.observations) || !Array.isArray(history.lots)
          || !Array.isArray(history.sales) || !Array.isArray(history.closures)) return true;
        const configured = (r: any) => Number(r.lotId) === scope.lotId && Number(r.userId) === scope.targetUserId;
        return history.participations.some(configured) || history.observations.some(configured);
      });
      // A form's opening-day default is not a historical rewrite: a first or
      // supplemental current configuration may retain the administrator's date.
      // Actual assigned_at and before/after audit still establish when it changed;
      // this path never publishes or replaces an old snapshot. Only a changed
      // date on an already sealed target (or unprovable legacy target) is blocked.
      if (hasSealedTargetDay && scope.requestedStartDate
        && scope.requestedStartDate !== scope.previousStartDate && scope.requestedStartDate <= latest) {
        throw new Error('该成员已有封存分配，不能将开始日期改到已过截止的历史日期；保留原日期可保存当前调整');
      }
      if (activation && activation <= latest && hasSealedTargetDay) {
        const published = new Set(saved.map(row => row.snapshot_date));
        // Earlier days for OTHER lots are not evidence this lot ever existed.
        for (let date = activation > targetEffective ? activation : targetEffective; date <= latest; date = shiftStockSessionDate(date, 1)) {
          if (!published.has(date)) reject();
        }
      }
      // The SELECT itself may have crossed cutoff. Re-read before allowing any write.
      if (latestCryptoPortfolioSnapshotDate(new Date()) !== latest) continue;
      checkedLatest = latest;
      return;
    }
  };
  await check();
  return check;
}

export async function readCryptoPortfolioAllocationAuditState(conn: any, scope: {
  ledgerId: number; categoryId: number; lotId: number; targetUserId: number;
}): Promise<{ participation: any; observation: any }> {
  const params = [scope.ledgerId, scope.categoryId, scope.lotId, scope.targetUserId];
  const [participations] = await conn.execute(`SELECT id,ledger_id,category_id,lot_id,user_id,
    allocated_quantity,remaining_quantity,entry_price,
    DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date,DATE_FORMAT(pause_date,'%Y-%m-%d') AS pause_date,
    DATE_FORMAT(assigned_at,'%Y-%m-%d %H:%i:%s') AS assigned_at,DATE_FORMAT(updated_at,'%Y-%m-%d %H:%i:%s') AS updated_at
    FROM ledger_stock_lot_participations WHERE ledger_id=? AND category_id=? AND lot_id=? AND user_id=?`, params);
  let observations: any[] = [];
  try {
    [observations] = await conn.execute(`SELECT ledger_id,category_id,lot_id,user_id,enabled,quantity,entry_price,
      DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date,DATE_FORMAT(pause_date,'%Y-%m-%d') AS pause_date,
      DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s') AS assigned_at,DATE_FORMAT(updated_at,'%Y-%m-%d %H:%i:%s') AS updated_at
      FROM ledger_stock_lot_observations WHERE ledger_id=? AND category_id=? AND lot_id=? AND user_id=?`, params);
  } catch (error) { if (!missingTable(error)) throw error; }
  return { participation: participations[0] ?? null, observation: observations[0] ?? null };
}

/** Append actual-time before/after evidence in the existing transaction. This is
 * a note, NOT a trade/closure/refund and has no quantity, price or replacement link.
 * Historical reconstruction may use this explicit record, never rewind updated_at
 * or assume today's changed allocation/entry price applied to an unpublished day.
 */
export async function appendCryptoPortfolioAllocationAudit(conn: any, input: {
  ledgerId: number; categoryId: number; lotId: number; symbol: string; targetUserId: number; operator: number;
  kind: 'participation' | 'observation'; before: unknown; after: unknown;
}): Promise<void> {
  const effectiveAt = new Date();
  const note = `[当前分配变更] ${JSON.stringify({ version: 1, kind: 'portfolio_allocation_audit',
    ledgerId: input.ledgerId, categoryId: input.categoryId, lotId: input.lotId, userId: input.targetUserId,
    configuration: input.kind, effectiveAt: effectiveAt.toISOString(),
    effectiveDate: getCryptoPortfolioTradeSettlementDate(effectiveAt), operator: input.operator,
    before: input.before, after: input.after })}`;
  if (Buffer.byteLength(note, 'utf8') > 65_535) throw new Error('分配变更审计过长，无法完整保存');
  const wallTime = new Date(effectiveAt.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 19).replace('T', ' ');
  await conn.execute(`INSERT INTO ledger_stock_events
    (ledger_id,category_id,event_type,symbol,actual_traded_at,server_registered_at,note,created_by)
    VALUES (?,?,'note',?,?,?,?,?)`, [input.ledgerId, input.categoryId, input.symbol, wallTime, wallTime, note, input.operator]);
}
