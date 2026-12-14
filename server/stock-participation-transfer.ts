import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import type { StockTransferInput, StockTransferCreateInput, StockTransferPreview, StockTransferRecord,
  StockTransferHistory, StockTransferClosure } from '../shared/stock-participation-transfer';
import { parsePortfolioInstrument, type PortfolioCurrency } from '../shared/portfolio-instruments';
import { cryptoPortfolioBeijingDate, getCryptoPortfolioEffectiveDate } from '../shared/crypto-portfolio-policy';
import { isLedger37FullManager } from '../shared/ledger37-permissions';
import { readTagVisible } from '../shared/tag-visibility';
import { readStockLotDownsideRules, readStockLotDownsideMemberEpochs } from './stock-lot-downside-rules';
import { readUserTagDownsideOverrides } from './user-tag-downside-overrides';
import { stockUserTagOverrideVersion } from './shared/stock-user-tag-downside';
import { stockLotDownsideMemberEntryAt, selectStockLotDownsideRule, stockLotDownsideHistoricalEntryProof,
  resolveStockLotDownsideHistoricalRules, type StockLotDownsideHistoricalQuote,
  type StockLotDownsideRule, type StockLotDownsideMemberEpoch } from '../shared/stock-lot-downside';
import type { UserTagDownsideOverride } from '../shared/user-tag-downside-override';
import { stockTransferQuantityUnits, stockTransferUnitsNumber, stockTransferSettlementDate,
  valueStockTransferSlice, stockTransferRecipientBasis, transferRound } from './shared/stock-transfer-accounting';
import { stockTransferRecipientEntryProof } from './shared/stock-transfer-history';

export type StockTransferContext = { userId: number; systemRole?: string; isViewingAs?: boolean };
export type StockTransferScope = { ledgerId: 37; categoryId: number; lotId?: number; userId: number; systemRole?: string; isViewingAs?: boolean };
export type StockTransferClosureSnapshot = StockTransferClosure & {
  ledgerId: number; categoryId: number; sourceSnapshot: Record<string, any>;
  recipientEntryCountedOffset: number; recipientCountedEntryPrice: number;
  sourceRuleVersion: number; recipientRuleVersion: number; fxEvidence: Record<string, any>;
};
const MASTER = 'ledger_stock_participation_transfers';
const CLOSURES = 'ledger_stock_participation_transfer_closures';
const PARTICIPATIONS = 'ledger_stock_lot_participations';
const REQUIRED_MASTER = ['id','request_id','ledger_id','category_id','lot_id','from_user_id','to_user_id','from_name','to_name','symbol','stock_name','currency','quantity','transfer_price','effective_at','settlement_date','raw_realized_pnl','counted_realized_pnl','raw_realized_pnl_cny','counted_realized_pnl_cny','fx_rate','fx_as_of','note','created_by','payload_hash','fx_evidence','created_at'];
const REQUIRED_CLOSURES = ['id','transfer_id','ledger_id','category_id','participation_id','recipient_participation_id','lot_id','from_user_id','to_user_id','quantity','entry_price','transfer_price','counted_transfer_price','entry_counted_offset','raw_realized_pnl','counted_realized_pnl','raw_realized_pnl_cny','counted_realized_pnl_cny','currency','fx_rate','fx_as_of','effective_at','settlement_date','source_snapshot','recipient_entry_counted_offset','recipient_counted_entry_price','source_rule_version','recipient_rule_version','fx_evidence'];
const missing = (e: any) => e?.code === 'ER_NO_SUCH_TABLE' || e?.errno === 1146;
function fail(message: string, code: 'BAD_REQUEST' | 'FORBIDDEN' | 'PRECONDITION_FAILED' | 'CONFLICT' = 'PRECONDITION_FAILED'): never { throw new TRPCError({ code, message }); }
function repreview(): never { return fail('预览已过期或份额、规则、生效日发生变化，请重新预览', 'CONFLICT'); }
function schemaMissing(): never { return fail('份额转让结构未安装，请管理员显式运行installStockTransferSchema迁移'); }
const positiveId = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v > 0;
const mysqlUtc = (s: string) => new Date(s).toISOString().slice(0, 23).replace('T', ' ');
const mysqlBeijing = (s: string) => new Date(Date.parse(s) + 8 * 3600000).toISOString().slice(0, 19).replace('T', ' ');
const businessInstant = (now: Date) => new Date(Math.floor(now.getTime()/1000)*1000).toISOString();
const isoUtc = (v: any) => v instanceof Date ? v.toISOString() : /(?:Z|[+-]\d\d:\d\d)$/.test(String(v)) ? String(v) : `${String(v).replace(' ', 'T')}Z`;
const isoBeijing = (v: any) => v instanceof Date ? v.toISOString() : /(?:Z|[+-]\d\d:\d\d)$/.test(String(v)) ? String(v) : `${String(v).replace(' ', 'T')}+08:00`;
const json = (v: any) => typeof v === 'string' ? JSON.parse(v) : v;
const hash = (v: any) => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const num = (v: any) => { if (v === null || v === undefined || !Number.isFinite(Number(v))) fail('份额转让数据数值损坏'); return Number(v); };
async function rows(conn: any, sql: string, params: any[] = []): Promise<any[]> {
  const [found] = await conn.execute(sql, params);
  if (!Array.isArray(found)) fail('份额转让查询结果损坏');
  return found;
}
async function indexes(conn: any, table: string) {
  const found = await rows(conn, `SELECT INDEX_NAME,NON_UNIQUE,COLUMN_NAME,SEQ_IN_INDEX FROM information_schema.statistics
    WHERE table_schema=DATABASE() AND table_name=? ORDER BY INDEX_NAME,SEQ_IN_INDEX`, [table]);
  const map = new Map<string, { name: string; unique: boolean; columns: string[] }>();
  for (const r of found) {
    const name = String(r.INDEX_NAME ?? r.index_name);
    const item = map.get(name) ?? { name, unique: Number(r.NON_UNIQUE ?? r.non_unique) === 0, columns: [] };
    item.columns.push(String(r.COLUMN_NAME ?? r.column_name)); map.set(name, item);
  }
  return Array.from(map.values());
}
const pair = (idx: { columns: string[] }) => idx.columns.length === 2 && idx.columns.includes('lot_id') && idx.columns.includes('user_id');

/** SELECT-only; no permanent negative cache, so explicit migration is immediately visible. */
export async function stockTransferSchemaReady(conn: any): Promise<boolean> {
  const found = await rows(conn, `SELECT TABLE_NAME,COLUMN_NAME FROM information_schema.columns
    WHERE table_schema=DATABASE() AND table_name IN (?,?,?)`, [MASTER,CLOSURES,PARTICIPATIONS]);
  const has = (table: string, fields: string[]) => fields.every(field => found.some(r => String(r.TABLE_NAME ?? r.table_name) === table && String(r.COLUMN_NAME ?? r.column_name) === field));
  if (!has(MASTER, REQUIRED_MASTER) || !has(CLOSURES, REQUIRED_CLOSURES)
    || !has(PARTICIPATIONS, ['id','start_date','pause_date','assigned_at','updated_at','allocated_quantity','remaining_quantity'])) return false;
  const pi = await indexes(conn, PARTICIPATIONS);
  if (pi.some(i => i.unique && pair(i)) || !pi.some(i => !i.unique && pair(i))) return false;
  return (await indexes(conn, MASTER)).some(i => i.unique && i.columns.join(',') === 'ledger_id,request_id');
}

/** EXPLICIT maintenance only. Never called by preview/create/history or any read helper.
 * MySQL DDL auto-commits: caller must use a dedicated maintenance connection, not a business transaction.
 * Creates audit tables and changes index metadata only; does not rewrite ANY existing row.
 */
export async function installStockTransferSchema(conn: any): Promise<void> {
  await conn.execute(`CREATE TABLE IF NOT EXISTS ${MASTER} (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, request_id VARCHAR(100) NOT NULL,
    ledger_id INT NOT NULL, category_id INT NOT NULL, lot_id BIGINT NOT NULL,
    from_user_id INT NOT NULL, to_user_id INT NOT NULL, from_name VARCHAR(120) NOT NULL, to_name VARCHAR(120) NOT NULL,
    symbol VARCHAR(64) NOT NULL, stock_name VARCHAR(80) NOT NULL, currency VARCHAR(4) NOT NULL,
    quantity DECIMAL(24,8) NOT NULL, transfer_price DECIMAL(20,8) NOT NULL,
    effective_at DATETIME(3) NOT NULL COMMENT 'UTC server preview instant; never client backfill', settlement_date DATE NOT NULL,
    raw_realized_pnl DECIMAL(30,12) NOT NULL, counted_realized_pnl DECIMAL(30,12) NOT NULL,
    raw_realized_pnl_cny DECIMAL(30,12) NOT NULL, counted_realized_pnl_cny DECIMAL(30,12) NOT NULL,
    fx_rate DECIMAL(24,12) NOT NULL, fx_as_of DATETIME(3) NOT NULL COMMENT 'UTC quote evidence', fx_evidence JSON NOT NULL,
    note VARCHAR(1000) NOT NULL, created_by INT NOT NULL, payload_hash CHAR(64) NOT NULL,
    created_at DATETIME(3) NOT NULL COMMENT 'UTC actual commit audit time',
    UNIQUE KEY uk_stock_transfer_request (ledger_id,request_id), INDEX idx_stock_transfer_scope (ledger_id,category_id,lot_id,id),
    INDEX idx_stock_transfer_members (ledger_id,category_id,from_user_id,to_user_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  await conn.execute(`CREATE TABLE IF NOT EXISTS ${CLOSURES} (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, transfer_id BIGINT NOT NULL, ledger_id INT NOT NULL, category_id INT NOT NULL,
    participation_id BIGINT NOT NULL, recipient_participation_id BIGINT NOT NULL, lot_id BIGINT NOT NULL,
    from_user_id INT NOT NULL, to_user_id INT NOT NULL, quantity DECIMAL(24,8) NOT NULL,
    entry_price DECIMAL(20,8) NOT NULL, transfer_price DECIMAL(20,8) NOT NULL, counted_transfer_price DECIMAL(30,12) NOT NULL,
    entry_counted_offset DECIMAL(30,12) NOT NULL,
    raw_realized_pnl DECIMAL(30,12) NOT NULL, counted_realized_pnl DECIMAL(30,12) NOT NULL,
    raw_realized_pnl_cny DECIMAL(30,12) NOT NULL, counted_realized_pnl_cny DECIMAL(30,12) NOT NULL,
    currency VARCHAR(4) NOT NULL, fx_rate DECIMAL(24,12) NOT NULL, fx_as_of DATETIME(3) NOT NULL,
    effective_at DATETIME(3) NOT NULL, settlement_date DATE NOT NULL,
    source_snapshot JSON NOT NULL COMMENT 'immutable closed source slice, original dates/config and own rule proof',
    recipient_entry_counted_offset DECIMAL(30,12) NOT NULL, recipient_counted_entry_price DECIMAL(30,12) NOT NULL,
    source_rule_version INT NOT NULL, recipient_rule_version INT NOT NULL, fx_evidence JSON NOT NULL,
    UNIQUE KEY uk_stock_transfer_slice (transfer_id,participation_id),
    INDEX idx_stock_transfer_closure_scope (ledger_id,category_id,lot_id),
    INDEX idx_stock_transfer_closure_source (participation_id), INDEX idx_stock_transfer_closure_recipient (recipient_participation_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
  for (const idx of await indexes(conn, PARTICIPATIONS)) {
    if (!idx.unique || !pair(idx)) continue;
    // Reuse the old key name, now nonunique; identifier is escaped, never caller input.
    const quoted = '`' + idx.name.replaceAll('`', '``') + '`';
    await conn.execute(`ALTER TABLE ${PARTICIPATIONS} DROP INDEX ${quoted}, ADD INDEX ${quoted} (lot_id,user_id)`);
  }
  if (!(await indexes(conn, PARTICIPATIONS)).some(i => !i.unique && pair(i))) {
    await conn.execute(`ALTER TABLE ${PARTICIPATIONS} ADD INDEX idx_stock_transfer_lot_user (lot_id,user_id)`);
  }
  if (!await stockTransferSchemaReady(conn)) schemaMissing();
}
const TIME_FIELDS = `DATE_FORMAT(effective_at,'%Y-%m-%dT%H:%i:%s.%fZ') AS effective_at,
  DATE_FORMAT(fx_as_of,'%Y-%m-%dT%H:%i:%s.%fZ') AS fx_as_of, DATE_FORMAT(settlement_date,'%Y-%m-%d') AS settlement_date`;
function decodeRecord(r: any): StockTransferRecord {
  return { id: num(r.id), requestId: r.request_id, ledgerId: 37, categoryId: num(r.category_id), lotId: num(r.lot_id),
    fromUserId: num(r.from_user_id), toUserId: num(r.to_user_id), fromName: r.from_name, toName: r.to_name,
    symbol: r.symbol, stockName: r.stock_name, currency: r.currency, quantity: num(r.quantity), transferPrice: num(r.transfer_price),
    effectiveAt: isoUtc(r.effective_at), settlementDate: r.settlement_date, rawRealizedPnl: num(r.raw_realized_pnl),
    countedRealizedPnl: num(r.counted_realized_pnl), rawRealizedPnlCny: num(r.raw_realized_pnl_cny),
    countedRealizedPnlCny: num(r.counted_realized_pnl_cny), fxRate: num(r.fx_rate), fxAsOf: isoUtc(r.fx_as_of), note: r.note, createdBy: num(r.created_by) };
}
/** SELECT-only, compatible with old databases missing the transfer table. Extra snapshot fields
 * preserve source history for calendars AND recipient native counted basis for future reads/sales. */
export async function readStockTransferClosures(conn: any, ledgerId: number, categoryId: number, userId?: number): Promise<StockTransferClosureSnapshot[]> {
  if (ledgerId !== 37 || !positiveId(categoryId) || (userId !== undefined && !positiveId(userId))) fail('转让关闭查询范围无效', 'BAD_REQUEST');
  let found: any[];
  try { found = await rows(conn, `SELECT *,${TIME_FIELDS} FROM ${CLOSURES} WHERE ledger_id=? AND category_id=?
    ${userId === undefined ? '' : 'AND (from_user_id=? OR to_user_id=?)'} ORDER BY effective_at,id`, [ledgerId,categoryId,...(userId === undefined ? [] : [userId,userId])]); }
  catch (e) { if (missing(e)) return []; throw e; }
  return found.map(r => ({ id: num(r.id), transferId: num(r.transfer_id), ledgerId: num(r.ledger_id), categoryId: num(r.category_id),
    participationId: num(r.participation_id), recipientParticipationId: num(r.recipient_participation_id), lotId: num(r.lot_id),
    fromUserId: num(r.from_user_id), toUserId: num(r.to_user_id), quantity: num(r.quantity), entryPrice: num(r.entry_price),
    transferPrice: num(r.transfer_price), countedTransferPrice: num(r.counted_transfer_price), entryCountedOffset: num(r.entry_counted_offset),
    rawRealizedPnl: num(r.raw_realized_pnl), countedRealizedPnl: num(r.counted_realized_pnl), rawRealizedPnlCny: num(r.raw_realized_pnl_cny),
    countedRealizedPnlCny: num(r.counted_realized_pnl_cny), currency: r.currency, fxRate: num(r.fx_rate), fxAsOf: isoUtc(r.fx_as_of),
    effectiveAt: isoUtc(r.effective_at), settlementDate: r.settlement_date, sourceSnapshot: json(r.source_snapshot),
    recipientEntryCountedOffset: num(r.recipient_entry_counted_offset), recipientCountedEntryPrice: num(r.recipient_counted_entry_price),
    sourceRuleVersion: num(r.source_rule_version), recipientRuleVersion: num(r.recipient_rule_version), fxEvidence: json(r.fx_evidence) }));
}
/** Pure immutable transfer entry evidence; merge into existing member epochs in core/calendar reads.
 * No table write and no fake market quote. Omit ruleVersion to preserve legacy epoch semantics;
 * dated/owner rules still resolve their own current-version formula from the raw entry basis.
 */
export function stockTransferRecipientEpochs(closures: readonly StockTransferClosureSnapshot[]): StockLotDownsideMemberEpoch[] {
  return closures.map(c => ({ ledgerId:c.ledgerId,categoryId:c.categoryId,lotId:c.lotId,
    participationId:c.recipientParticipationId,userId:c.toUserId,effectiveAt:c.effectiveAt,
    rawPrice:c.transferPrice,countedPrice:c.recipientCountedEntryPrice,entryCountedOffset:c.recipientEntryCountedOffset }));
}
export async function readStockTransferLotIds(conn: any, ledgerId: number, categoryId: number): Promise<Set<number>> {
  if (ledgerId !== 37 || !positiveId(categoryId)) fail('转让查询范围无效', 'BAD_REQUEST');
  try { return new Set((await rows(conn, `SELECT DISTINCT lot_id FROM ${MASTER} WHERE ledger_id=? AND category_id=?`, [ledgerId,categoryId])).map(r => num(r.lot_id))); }
  catch (e) { if (missing(e)) return new Set(); throw e; }
}
export async function hasStockLotTransfers(conn: any, scope: { ledgerId: number; categoryId: number; lotId: number }): Promise<boolean> {
  if (scope.ledgerId !== 37) return false;
  if (!positiveId(scope.categoryId) || !positiveId(scope.lotId)) fail('转让lot查询范围无效', 'BAD_REQUEST');
  try { return (await rows(conn, `SELECT id FROM ${MASTER} WHERE ledger_id=? AND category_id=? AND lot_id=? LIMIT 1`,
    [scope.ledgerId,scope.categoryId,scope.lotId])).length > 0; }
  catch (e) { if (missing(e)) return false; throw e; }
}
/** Caller must hold the same scoped lot lock before a legacy write; preview guard is advisory only. */
export async function assertStockTransferAllocationMutable(conn: any, ledgerId: number, categoryId: number, lotId: number, userId?: number): Promise<void> {
  if (ledgerId !== 37) return;
  if (!positiveId(categoryId) || !positiveId(lotId) || (userId !== undefined && !positiveId(userId))) fail('转让分配防护范围无效', 'BAD_REQUEST');
  try {
    const found = await rows(conn, `SELECT id FROM ${MASTER} WHERE ledger_id=? AND category_id=? AND lot_id=?
      ${userId === undefined ? '' : 'AND (from_user_id=? OR to_user_id=?)'} LIMIT 1`, [ledgerId,categoryId,lotId,...(userId === undefined ? [] : [userId,userId])]);
    if (found.length) fail('已有份额转让，请通过转让调整，历史参与记录不能直接覆盖', 'CONFLICT');
  } catch (e) { if (missing(e)) return; throw e; }
}

/** Batch form: one transfer-protection query covers all members in the same lot. */
export async function assertStockTransferAllocationMutableForUsers(conn: any, ledgerId: number, categoryId: number, lotId: number, userIds: number[]): Promise<void> {
  if (ledgerId !== 37) return;
  const unique = Array.from(new Set(userIds));
  if (!positiveId(categoryId) || !positiveId(lotId) || unique.some((userId) => !positiveId(userId))) fail('转让分配防护范围无效', 'BAD_REQUEST');
  if (unique.length === 0) return;
  const placeholders = unique.map(() => '?').join(',');
  try {
    const found = await rows(conn, `SELECT id FROM ${MASTER} WHERE ledger_id=? AND category_id=? AND lot_id=?
      AND (from_user_id IN (${placeholders}) OR to_user_id IN (${placeholders})) LIMIT 1`,
    [ledgerId, categoryId, lotId, ...unique, ...unique]);
    if (found.length) fail('已有份额转让，请通过转让调整，历史参与记录不能直接覆盖', 'CONFLICT');
  } catch (e) { if (missing(e)) return; throw e; }
}

export type StockTransferFxQuote = { rate: number; asOf: string; pair: string; source: string; stale: boolean; [key: string]: any };
export type StockTransferDependencies = {
  connection(): Promise<any>; now(): Date; fx(currency: PortfolioCurrency): Promise<StockTransferFxQuote | null>;
  rules(conn: any, ledgerId: number, categoryId: number): Promise<StockLotDownsideRule[]>;
  overrides(conn: any, ledgerId: number): Promise<UserTagDownsideOverride[]>;
  epochs(conn: any, ledgerId: number, categoryId: number): Promise<StockLotDownsideMemberEpoch[]>;
  /** Optional parent cache invalidation; called ONLY after a committed transfer, never inside transaction. */
  afterCommit?(scope: { ledgerId: 37; categoryId: number; lotId: number }): void | Promise<void>;
};
function normalizeInput(input: StockTransferInput & StockTransferContext, create = false): StockTransferInput {
  const allowed = new Set(['ledgerId','categoryId','lotId','fromUserId','toUserId','quantity','transferPrice','note','userId','systemRole','isViewingAs',...(create ? ['requestId','previewToken'] : [])]);
  if (!input || typeof input !== 'object' || Array.isArray(input) || Reflect.ownKeys(input).some(k => typeof k !== 'string' || !allowed.has(k))
    || input.ledgerId !== 37 || ![input.categoryId,input.lotId,input.fromUserId,input.toUserId,input.userId].every(positiveId)
    || input.fromUserId === input.toUserId || typeof input.quantity !== 'number' || typeof input.transferPrice !== 'number'
    || (input.note !== undefined && (typeof input.note !== 'string' || input.note.length > 1000))
    || (input.isViewingAs !== undefined && typeof input.isViewingAs !== 'boolean')
    || (input.systemRole !== undefined && typeof input.systemRole !== 'string')) fail('份额转让输入无效；不接受客户端生效时间', 'BAD_REQUEST');
  stockTransferQuantityUnits(input.quantity);
  if (input.transferPrice <= 0 || input.transferPrice >= 1e12 || !Number.isFinite(input.transferPrice)
    || Number(input.transferPrice.toFixed(8)) !== input.transferPrice) fail('转让价必须大于0，最多8位小数', 'BAD_REQUEST');
  if (input.isViewingAs) fail('代看模式禁止份额转让', 'FORBIDDEN');
  return { ledgerId: 37, categoryId: input.categoryId, lotId: input.lotId, fromUserId: input.fromUserId,
    toUserId: input.toUserId, quantity: input.quantity, transferPrice: input.transferPrice, note: input.note ?? '' };
}
function checkWriteEnvironment() {
  if (process.env.PREVIEW_READONLY === 'true' || process.env.FAST_PREVIEW === 'true' || process.env.DEV_BYPASS_AUTH === 'true') fail('只读预览或DEV身份禁止提交份额转让', 'FORBIDDEN');
}
async function access(conn: any, input: { ledgerId: number; categoryId: number } & StockTransferContext, write: boolean, lock = false) {
  const found = await rows(conn, `SELECT c.id,c.ledgerId,c.name,c.parentId,c.accounting_mode,l.ownerId AS owner_id,
    m.userId AS member_user_id,m.initial_balances,m.member_type
    FROM ledger_categories c INNER JOIN ledgers l ON l.id=c.ledgerId
    LEFT JOIN ledger_members m ON m.ledgerId=c.ledgerId AND m.userId=?
    WHERE c.ledgerId=? AND c.id=?${lock ? ' FOR UPDATE' : ''}`, [input.userId,input.ledgerId,input.categoryId]);
  const r = found[0];
  if (found.length !== 1 || r.parentId !== null || r.accounting_mode !== 'stock_portfolio') fail('该标签不是可用股票持仓模式', 'FORBIDDEN');
  const canManage = isLedger37FullManager({ ledgerId: input.ledgerId, userId: input.userId, ownerId: r.owner_id, isViewingAs: input.isViewingAs });
  if (!r.member_user_id && !canManage) fail('您不是此账本成员', 'FORBIDDEN');
  let balances: any = {};
  try { balances = r.initial_balances ? json(r.initial_balances) : {}; }
  catch { fail('标签可见性配置损坏', 'FORBIDDEN'); }
  if (!readTagVisible(balances, String(r.name))) fail('您无权查看此标签', 'FORBIDDEN');
  if (write && !canManage) fail('仅37号账本实际所有者本人可转让份额', 'FORBIDDEN');
  return { canManage, categoryName: String(r.name), ownerId: num(r.owner_id) };
}

type State = Awaited<ReturnType<typeof loadState>>;
async function loadState(conn: any, input: StockTransferInput & StockTransferContext, effectiveAt: string, deps: StockTransferDependencies, lock: boolean) {
  const lotRows = await rows(conn, `SELECT l.*,DATE_FORMAT(l.opened_at,'%Y-%m-%d %H:%i:%s') AS opened_at,
    e.status AS opening_status,DATE_FORMAT(e.actual_traded_at,'%Y-%m-%d %H:%i:%s') AS opening_actual_traded_at,
    DATE_FORMAT(e.server_registered_at,'%Y-%m-%d %H:%i:%s') AS opening_registered_at,
    DATE_FORMAT(e.settlement_effective_date,'%Y-%m-%d') AS opening_effective_date
    FROM ledger_stock_lots l INNER JOIN ledger_stock_events e ON e.id=l.opened_event_id AND e.ledger_id=l.ledger_id AND e.category_id=l.category_id
    WHERE l.ledger_id=? AND l.category_id=? AND l.id=?${lock ? ' FOR UPDATE' : ''}`, [37,input.categoryId,input.lotId]);
  const lot = lotRows[0];
  if (lotRows.length !== 1 || lot.opening_status !== 'active' || Date.parse(isoBeijing(lot.opened_at)) > Date.parse(effectiveAt)) fail('实体持仓不存在、已作废或尚未生效');
  const instrument = parsePortfolioInstrument(lot.symbol); if (!instrument) fail('实体持仓资产身份无效');
  const members = await rows(conn, `SELECT m.id,m.userId,m.member_type,m.initial_balances,u.id AS real_user_id,COALESCE(u.name,u.username,'') AS name
    FROM ledger_members m INNER JOIN users u ON u.id=m.userId WHERE m.ledgerId=? AND m.userId IN (?,?) ORDER BY m.userId,m.id${lock ? ' FOR UPDATE' : ''}`,
  [37,...[input.fromUserId,input.toUserId].sort((a,b) => a-b)]);
  if (members.length !== 2 || [input.fromUserId,input.toUserId].some(id => !members.some(m => Number(m.userId) === id && m.member_type === 'real' && Number(m.real_user_id) === id))) fail('转出人和接收人必须是同账本真人成员');
  const observations = await rows(conn, `SELECT *,DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date,DATE_FORMAT(pause_date,'%Y-%m-%d') AS pause_date
    FROM ledger_stock_lot_observations WHERE ledger_id=? AND category_id=? AND lot_id=? AND user_id IN (?,?) ORDER BY user_id,id${lock ? ' FOR UPDATE' : ''}`,
  [37,input.categoryId,input.lotId,...[input.fromUserId,input.toUserId].sort((a,b) => a-b)]);
  if (observations.some(o => Number(o.enabled) === 1)) fail('转出人或接收人已启用观察账户，请先显式处理观察设置，不自动释放真实份额');
  const participations = await rows(conn, `SELECT *,DATE_FORMAT(start_date,'%Y-%m-%d') AS start_date,DATE_FORMAT(pause_date,'%Y-%m-%d') AS pause_date,
    DATE_FORMAT(assigned_at,'%Y-%m-%d %H:%i:%s') AS assigned_at,DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s') AS created_at,
    DATE_FORMAT(updated_at,'%Y-%m-%d %H:%i:%s') AS updated_at FROM ${PARTICIPATIONS}
    WHERE ledger_id=? AND category_id=? AND lot_id=? ORDER BY assigned_at,id${lock ? ' FOR UPDATE' : ''}`, [37,input.categoryId,input.lotId]);
  const closures = await readStockTransferClosures(conn,37,input.categoryId);
  const relevantClosures = closures.filter(c => c.lotId === input.lotId);
  const allRules = (await deps.rules(conn,37,input.categoryId)).filter(r => r.lotId === input.lotId);
  const overrides = (await deps.overrides(conn,37)).filter(o => o.categoryId === input.categoryId && [input.fromUserId,input.toUserId].includes(o.targetUserId));
  const epochs = (await deps.epochs(conn,37,input.categoryId)).filter(e => e.lotId === input.lotId);
  let historicalQuotes: StockLotDownsideHistoricalQuote[] = [];
  if (allRules.some(r => r.startDate && r.baselineSource !== 'owner_threshold' && r.activationMode !== 'auto_drop')) {
    // Immutable published close evidence ONLY; no live price, no lazy history creation.
    const quotes = await rows(conn, `SELECT symbol,price,session_date,DATE_FORMAT(captured_at,'%Y-%m-%d %H:%i:%s') AS captured_at
      FROM ledger_stock_unified_close_prices WHERE ledger_id=? AND category_id=? AND symbol=? ORDER BY session_date,captured_at`, [37,input.categoryId,lot.symbol]);
    historicalQuotes = quotes.map(q => ({ symbol:q.symbol, price:num(q.price), priceDate:String(q.session_date).slice(0,10), quoteAsOf:isoBeijing(q.captured_at), verified:true }));
  }
  const rules = resolveStockLotDownsideHistoricalRules({ rules:allRules, lots:[{ lotId:input.lotId,symbol:lot.symbol,openedAt:isoBeijing(lot.opened_at),unitCost:num(lot.unit_cost) }], quotes:historicalQuotes, now:new Date(effectiveAt) });
  const today = cryptoPortfolioBeijingDate(new Date(effectiveAt));
  const source = participations.filter(p => {
    if (Number(p.user_id) !== input.fromUserId || stockTransferQuantityUnits(p.remaining_quantity,true) <= BigInt(0)
      || Date.parse(isoBeijing(p.assigned_at)) > Date.parse(effectiveAt) || (p.pause_date && p.pause_date <= today)) return false;
    const start = p.start_date || String(lot.opened_at).slice(0,10);
    if (start <= today) return true;
    // Fresh actual crypto segments are already real, even if their first natural-day grid is tomorrow.
    const birth = relevantClosures.find(c => c.recipientParticipationId === Number(p.id));
    return instrument.market === 'CRYPTO' && start <= getCryptoPortfolioEffectiveDate(effectiveAt,effectiveAt)
      && (birth ? Date.parse(birth.effectiveAt) <= Date.parse(effectiveAt)
        : start === getCryptoPortfolioEffectiveDate(isoBeijing(p.assigned_at),isoBeijing(p.assigned_at)));
  });
  const total = (list: any[]) => list.reduce((n,p) => n + stockTransferQuantityUnits(p.remaining_quantity,true),BigInt(0));
  const fromBefore = total(source), toBefore = total(participations.filter(p => Number(p.user_id) === input.toUserId));
  const allBefore = total(participations);
  if (allBefore > stockTransferQuantityUnits(lot.initial_quantity)) fail('同lot真实份额总数超过实体持仓，拒绝转让');
  if (stockTransferQuantityUnits(input.quantity) > fromBefore) fail('转让数量超过当前可转让的剩余真实份额', 'BAD_REQUEST');
  const settlementDate = stockTransferSettlementDate(lot.symbol,effectiveAt,lot.opening_effective_date);
  return { lot, instrument, members, observations, participations, closures:relevantClosures, source, fromBefore, toBefore,
    allBefore, rules, overrides, epochs, historicalQuotes, settlementDate };
}
function fingerprint(state: State, ownerId: number) {
  // Include raw row columns and all rule versions/epochs/override dates, not merely derived totals.
  return hash({ ownerId, lot:state.lot, members:state.members, observations:state.observations, participations:state.participations,
    closures:state.closures, rules:state.rules, overrides:state.overrides, epochs:state.epochs, quotes:state.historicalQuotes, settlementDate:state.settlementDate });
}
function buildSlices(state: State, input: StockTransferInput, effectiveAt: string, rate: number) {
  let left = stockTransferQuantityUnits(input.quantity);
  const slices: any[] = [];
  for (const p of state.source) {
    if (left === BigInt(0)) break;
    const remaining = stockTransferQuantityUnits(p.remaining_quantity,true), take = remaining < left ? remaining : left;
    const birth = state.closures.find(c => c.recipientParticipationId === Number(p.id));
    const assignedAt = isoBeijing(p.assigned_at);
    const startDate = p.start_date || String(state.lot.opened_at).slice(0,10);
    const birthAt = stockTransferRecipientEntryProof(state.closures, { id:Number(p.id), lotId:input.lotId,
      userId:Number(p.user_id), symbol:state.lot.symbol, entryPrice:num(p.entry_price),
      allocatedQuantity:num(p.allocated_quantity), assignedAt, startDate });
    const entryAt = birthAt ?? stockLotDownsideMemberEntryAt(assignedAt,startDate);
    const entryRule = selectStockLotDownsideRule(state.rules,input.lotId,entryAt);
    const proof = entryRule?.baselineSource === 'owner_threshold' ? null : stockLotDownsideHistoricalEntryProof(state.lot.symbol,entryAt,state.historicalQuotes,new Date(effectiveAt));
    const openingEntry = Date.parse(entryAt) === Date.parse(isoBeijing(state.lot.opened_at));
    const value = valueStockTransferSlice({ lotId:input.lotId,participationId:num(p.id),userId:input.fromUserId,categoryId:input.categoryId,
      entryPrice:num(p.entry_price), quantity:stockTransferUnitsNumber(take),transferPrice:input.transferPrice,
      assignedAt:birth?.effectiveAt ?? assignedAt, startDate:birth ? undefined : startDate,effectiveAt,fxRate:rate,
      rules:state.rules,overrides:state.overrides,epochs:state.epochs,
      offsetRawPrice:birthAt || entryRule?.baselineSource === 'owner_threshold' ? num(p.entry_price)
        : openingEntry ? num(state.lot.unit_cost) : proof?.price,
      entryQuoteAsOf:birthAt ?? (openingEntry ? isoBeijing(state.lot.opened_at) : proof?.quoteAsOf) });
    const recipient = stockTransferRecipientBasis(state.rules,state.overrides,input.toUserId,input.categoryId,input.lotId,input.transferPrice,effectiveAt);
    slices.push({ source:p,quantity:stockTransferUnitsNumber(take),after:stockTransferUnitsNumber(remaining-take),...value,recipient,
      snapshot:{ ...p, assignedAt, startDate, entryAt, closedQuantity:stockTransferUnitsNumber(take),
        sourceRules:state.rules,sourceOverrideVersion:stockUserTagOverrideVersion(state.overrides,input.fromUserId,input.categoryId),
        recipientOverrideVersion:stockUserTagOverrideVersion(state.overrides,input.toUserId,input.categoryId),
        sourceEpochs:state.epochs.filter(e => e.participationId === Number(p.id)),birthTransferId:birth?.transferId ?? null,
        sourceEntryCountedOffset:value.entryCountedOffset,recipientBasis:recipient } });
    left -= take;
  }
  if (left !== BigInt(0)) fail('FIFO分片数量不守恒');
  return slices;
}
function validateFx(quote: StockTransferFxQuote | null, currency: PortfolioCurrency, effectiveAt: string, actualAt = effectiveAt): StockTransferFxQuote {
  if (currency === 'CNY') return { rate:1,asOf:effectiveAt,pair:'CNY/CNY',source:'cny_identity',stale:false };
  if (!quote || quote.pair !== `${currency}/CNY` || quote.stale !== false || !Number.isFinite(quote.rate) || quote.rate <= 0 || quote.rate >= 100
    || !quote.source || !/(?:Z|[+-]\d\d:\d\d)$/.test(quote.asOf) || !Number.isFinite(Date.parse(quote.asOf))
    || Date.parse(quote.originalAsOf ?? quote.asOf) > Date.parse(actualAt)
    || Math.floor(Date.parse(quote.asOf)/1000)*1000 > Date.parse(effectiveAt)) fail(`缺少有效${currency}/CNY汇率证据，转让未提交`);
  return { ...JSON.parse(JSON.stringify(quote)),originalAsOf:quote.originalAsOf ?? quote.asOf,
    asOf:businessInstant(new Date(quote.asOf)),timestampPrecision:'server_business_second_original_fx_preserved' };
}

/** Isolated service instance makes tests entirely independent of DB/real quotes. Production default
 * imports connection/FX modules lazily; importing this file starts no service and opens no DB. */
export function createStockParticipationTransferService(deps: StockTransferDependencies) {
  const secret = randomBytes(32), tokens = new Map<string, { ownerId:number; input:StockTransferInput; effectiveAt:string;
    expires:number; stateHash:string; fx:StockTransferFxQuote; preview:StockTransferPreview }>();
  const sign = (nonce: string, binding: string) => createHmac('sha256',secret).update(`${nonce}:${binding}`).digest('hex');
  const release = async (conn: any) => { if (typeof conn?.release === 'function') conn.release(); };
  const prune = (now:number) => { for (const [k,v] of Array.from(tokens.entries())) if (v.expires <= now) tokens.delete(k); while (tokens.size >= 1000) tokens.delete(tokens.keys().next().value!); };
  async function existing(conn:any, input:StockTransferCreateInput & StockTransferContext, payload:StockTransferInput) {
    const found = await rows(conn, `SELECT *,${TIME_FIELDS} FROM ${MASTER} WHERE ledger_id=? AND request_id=? LIMIT 1`, [37,input.requestId]);
    if (!found.length) return null;
    if (found[0].payload_hash !== hash(payload) || Number(found[0].created_by) !== input.userId) fail('requestId已用于不同转让内容', 'CONFLICT');
    return decodeRecord(found[0]);
  }
  async function previewStockParticipationTransfer(input:StockTransferInput & StockTransferContext): Promise<StockTransferPreview> {
    const payload = normalizeInput(input), conn = await deps.connection(); if (!conn) fail('独占数据库连接不可用');
    try {
      const auth = await access(conn,input,true);
      if (!await stockTransferSchemaReady(conn)) schemaMissing();
      // Effective instant is generated AFTER FX read so valid quote capture cannot be newer than it.
      const before = await loadState(conn,input,deps.now().toISOString(),deps,false);
      const quote = before.instrument.currency === 'CNY' ? null : await deps.fx(before.instrument.currency);
      const now = deps.now(), effectiveAt = businessInstant(now);
      const state = await loadState(conn,input,effectiveAt,deps,false);
      const fx = validateFx(quote,state.instrument.currency,effectiveAt,now.toISOString()), slices = buildSlices(state,payload,effectiveAt,fx.rate);
      const sum = (key:string) => transferRound(slices.reduce((v,s) => v+s[key],0));
      const nonce = randomBytes(24).toString('base64url'), expires = now.getTime()+120000, stateHash = fingerprint(state,auth.ownerId);
      const binding = hash({ ownerId:input.userId,input:payload,effectiveAt,expires,stateHash,fx });
      const token = `${nonce}.${sign(nonce,binding)}`;
      const preview:StockTransferPreview = { previewToken:token,expiresAt:new Date(expires).toISOString(),fromUserId:payload.fromUserId,toUserId:payload.toUserId,
        fromName:String(state.members.find(m => Number(m.userId) === payload.fromUserId)!.name),toName:String(state.members.find(m => Number(m.userId) === payload.toUserId)!.name),
        symbol:state.lot.symbol,stockName:state.lot.stock_name,currency:state.instrument.currency,quantity:payload.quantity,transferPrice:payload.transferPrice,
        effectiveAt,settlementDate:state.settlementDate,fromRemainingBefore:stockTransferUnitsNumber(state.fromBefore),
        fromRemainingAfter:stockTransferUnitsNumber(state.fromBefore-stockTransferQuantityUnits(payload.quantity)),toRemainingBefore:stockTransferUnitsNumber(state.toBefore),
        toRemainingAfter:stockTransferUnitsNumber(state.toBefore+stockTransferQuantityUnits(payload.quantity)),rawRealizedPnl:sum('rawRealizedPnl'),
        countedRealizedPnl:sum('countedRealizedPnl'),realizedPnlCny:sum('countedRealizedPnlCny'),fxRate:fx.rate,fxAsOf:fx.asOf,
        warnings:['仅转让内部真实份额；不产生真实买卖、费用、钱包流水。','接收人从转让价和自己的计入基线开始，不继承转出人历史收益。'] };
      prune(now.getTime()); tokens.set(nonce,{ ownerId:input.userId,input:payload,effectiveAt,expires,stateHash,fx,preview });
      return preview;
    } finally { await release(conn); }
  }
  async function createStockParticipationTransfer(input:StockTransferCreateInput & StockTransferContext): Promise<StockTransferRecord> {
    const payload = normalizeInput(input,true); checkWriteEnvironment();
    if (typeof input.requestId !== 'string' || !/^[A-Za-z0-9_-]{8,100}$/.test(input.requestId) || typeof input.previewToken !== 'string') fail('requestId或previewToken无效','BAD_REQUEST');
    const conn = await deps.connection(); if (!conn) fail('独占数据库连接不可用');
    let began = false, committed = false;
    try {
      await access(conn,input,true);
      if (!await stockTransferSchemaReady(conn)) schemaMissing();
      // Idempotency precedes token lookup/expiry: committed retries survive process restarts.
      const prior = await existing(conn,input,payload); if (prior) return prior;
      await conn.beginTransaction(); began = true;
      // Same lot is the serialization point for transfers, allocation edits and real sales.
      await rows(conn, `SELECT id FROM ledger_stock_lots WHERE ledger_id=? AND category_id=? AND id=? FOR UPDATE`, [37,input.categoryId,input.lotId]);
      const auth = await access(conn,input,true,true);
      const afterLockPrior = await existing(conn,input,payload); if (afterLockPrior) { await conn.rollback(); began=false; return afterLockPrior; }
      const [nonce,signature,...extra] = input.previewToken.split('.'), saved = tokens.get(nonce);
      if (!saved || extra.length || !/^[a-f0-9]{64}$/.test(signature ?? '') || saved.ownerId !== input.userId || hash(saved.input) !== hash(payload)) repreview();
      const binding = hash({ ownerId:saved.ownerId,input:saved.input,effectiveAt:saved.effectiveAt,expires:saved.expires,stateHash:saved.stateHash,fx:saved.fx });
      if (!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(sign(nonce,binding),'hex'))) repreview();
      const now = deps.now();
      if (now.getTime() >= saved.expires || now.getTime() < Date.parse(saved.effectiveAt)) repreview();
      const effectiveAt = businessInstant(now);
      const state = await loadState(conn,input,effectiveAt,deps,true);
      if (state.settlementDate !== saved.preview.settlementDate || fingerprint(state,auth.ownerId) !== saved.stateHash) repreview();
      validateFx(saved.fx,state.instrument.currency,effectiveAt,now.toISOString());
      const slices = buildSlices(state,payload,effectiveAt,saved.fx.rate);
      const previewSlices = buildSlices(state,payload,saved.effectiveAt,saved.fx.rate);
      const economics = (list:any[]) => list.map(s => ({ id:s.source.id,quantity:s.quantity,raw:s.rawRealizedPnl,counted:s.countedRealizedPnl,
        rawCny:s.rawRealizedPnlCny,countedCny:s.countedRealizedPnlCny,sourceOffset:s.entryCountedOffset,
        sourceRuleVersion:s.sourceRuleVersion,countedTransferPrice:s.countedTransferPrice,recipient:s.recipient }));
      if (hash(economics(slices)) !== hash(economics(previewSlices))) repreview();
      const sum = (key:string) => transferRound(slices.reduce((v,s) => v+s[key],0));
      const recordValues = [input.requestId,37,payload.categoryId,payload.lotId,payload.fromUserId,payload.toUserId,saved.preview.fromName,saved.preview.toName,
        state.lot.symbol,state.lot.stock_name,state.instrument.currency,payload.quantity,payload.transferPrice,mysqlUtc(effectiveAt),state.settlementDate,
        sum('rawRealizedPnl'),sum('countedRealizedPnl'),sum('rawRealizedPnlCny'),sum('countedRealizedPnlCny'),saved.fx.rate,mysqlUtc(saved.fx.asOf),
        JSON.stringify(saved.fx),payload.note,input.userId,hash(payload),mysqlUtc(now.toISOString())];
      const [master] = await conn.execute(`INSERT INTO ${MASTER}
        (request_id,ledger_id,category_id,lot_id,from_user_id,to_user_id,from_name,to_name,symbol,stock_name,currency,quantity,transfer_price,effective_at,settlement_date,
         raw_realized_pnl,counted_realized_pnl,raw_realized_pnl_cny,counted_realized_pnl_cny,fx_rate,fx_as_of,fx_evidence,note,created_by,payload_hash,created_at)
        VALUES (${recordValues.map(() => '?').join(',')})`, recordValues);
      if (Number(master.affectedRows) !== 1 || !positiveId(Number(master.insertId))) fail('转让主记录保存失败');
      for (const slice of slices) {
        // Preserve source id, allocated quantity, entry/dates and economic updated_at, including fully transferred rows.
        const [updated] = await conn.execute(`UPDATE ${PARTICIPATIONS} SET remaining_quantity=?,updated_at=updated_at
          WHERE id=? AND ledger_id=? AND category_id=? AND lot_id=? AND user_id=? AND remaining_quantity=?`,
        [slice.after,slice.source.id,37,payload.categoryId,payload.lotId,payload.fromUserId,slice.source.remaining_quantity]);
        if (Number(updated.affectedRows) !== 1) repreview();
        // NEVER ON DUPLICATE KEY: an existing recipient lot row retains its id/entry/start/config.
        const [recipient] = await conn.execute(`INSERT INTO ${PARTICIPATIONS}
          (ledger_id,category_id,lot_id,user_id,allocated_quantity,remaining_quantity,entry_price,start_date,pause_date,assigned_at,assigned_by,created_at,updated_at)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`, [37,payload.categoryId,payload.lotId,payload.toUserId,slice.quantity,slice.quantity,payload.transferPrice,
          cryptoPortfolioBeijingDate(new Date(effectiveAt)),null,mysqlBeijing(effectiveAt),input.userId,mysqlBeijing(now.toISOString()),mysqlBeijing(now.toISOString())]);
        if (Number(recipient.affectedRows) !== 1 || !positiveId(Number(recipient.insertId))) fail('接收参与段保存失败');
        const values = [master.insertId,37,payload.categoryId,slice.source.id,recipient.insertId,payload.lotId,payload.fromUserId,payload.toUserId,slice.quantity,
          num(slice.source.entry_price),payload.transferPrice,slice.countedTransferPrice,slice.entryCountedOffset,slice.rawRealizedPnl,slice.countedRealizedPnl,
          slice.rawRealizedPnlCny,slice.countedRealizedPnlCny,state.instrument.currency,saved.fx.rate,mysqlUtc(saved.fx.asOf),mysqlUtc(effectiveAt),state.settlementDate,
          JSON.stringify(slice.snapshot),slice.recipient.entryCountedOffset,slice.recipient.countedPrice,slice.sourceRuleVersion,slice.recipient.ruleVersion,JSON.stringify(saved.fx)];
        const [closed] = await conn.execute(`INSERT INTO ${CLOSURES}
          (transfer_id,ledger_id,category_id,participation_id,recipient_participation_id,lot_id,from_user_id,to_user_id,quantity,entry_price,transfer_price,counted_transfer_price,
           entry_counted_offset,raw_realized_pnl,counted_realized_pnl,raw_realized_pnl_cny,counted_realized_pnl_cny,currency,fx_rate,fx_as_of,effective_at,settlement_date,
           source_snapshot,recipient_entry_counted_offset,recipient_counted_entry_price,source_rule_version,recipient_rule_version,fx_evidence)
          VALUES (${values.map(() => '?').join(',')})`, values);
        if (Number(closed.affectedRows) !== 1) fail('转让收益关闭分片保存失败');
      }
      const allAfter = (await rows(conn, `SELECT remaining_quantity FROM ${PARTICIPATIONS} WHERE ledger_id=? AND category_id=? AND lot_id=?`,[37,payload.categoryId,payload.lotId]))
        .reduce((n,p) => n+stockTransferQuantityUnits(p.remaining_quantity,true),BigInt(0));
      if (allAfter !== state.allBefore) fail('转让后同lot真实数量不守恒，已拒绝保存');
      const result = await existing(conn,input,payload); if (!result) fail('转让提交记录缺失');
      await conn.commit(); began=false; committed=true; tokens.delete(nonce);
      return result;
    } catch (e:any) {
      if (began) { await conn.rollback(); began=false; }
      if (e?.code === 'ER_DUP_ENTRY') {
        // A competing request must be fully rolled back BEFORE any retry result is returned.
        const prior = await existing(conn,input,payload); if (prior) return prior;
        fail('并发转让冲突，请重新预览','CONFLICT');
      }
      throw e;
    } finally {
      await release(conn);
      if (committed && deps.afterCommit) { try { await deps.afterCommit({ ledgerId:37,categoryId:payload.categoryId,lotId:payload.lotId }); } catch { /* cache failure cannot turn a commit into apparent failure */ } }
    }
  }
  async function getStockParticipationTransfers(input:StockTransferScope): Promise<StockTransferHistory> {
    if (!input || input.ledgerId !== 37 || ![input.categoryId,input.userId].every(positiveId) || (input.lotId !== undefined && !positiveId(input.lotId))) fail('份额转让历史范围无效','BAD_REQUEST');
    const conn = await deps.connection(); if (!conn) fail('数据库连接不可用');
    try {
      const auth = await access(conn,input,false), ready = await stockTransferSchemaReady(conn);
      if (!ready) return { schemaReady:false,canManage:auth.canManage,records:[] };
      const found = await rows(conn, `SELECT *,${TIME_FIELDS} FROM ${MASTER} WHERE ledger_id=? AND category_id=?
        ${input.lotId === undefined ? '' : 'AND lot_id=?'} ${auth.canManage ? '' : 'AND (from_user_id=? OR to_user_id=?)'} ORDER BY effective_at DESC,id DESC LIMIT 500`,
      [37,input.categoryId,...(input.lotId === undefined ? [] : [input.lotId]),...(auth.canManage ? [] : [input.userId,input.userId])]);
      return { schemaReady:true,canManage:auth.canManage,records:found.map(decodeRecord) };
    } finally { await release(conn); }
  }
  return { previewStockParticipationTransfer,createStockParticipationTransfer,getStockParticipationTransfers };
}
const defaultService = createStockParticipationTransferService({
  connection:async () => (await import('./db')).getDbTransactionConnection(), now:() => new Date(),
  fx:async currency => currency === 'USD' ? (await import('./stock-usd-cny-rate')).getLiveStockUsdCnyQuote()
    : currency === 'USDT' ? (await import('./usdt-cny-rate')).getLiveUsdtCnyQuote() : null,
  rules:(conn,ledger,category) => readStockLotDownsideRules(conn,ledger,category,true),
  overrides:readUserTagDownsideOverrides,epochs:readStockLotDownsideMemberEpochs,
  afterCommit:async () => (await import('./ledger-stock-portfolio')).invalidateStockAutoDownsideDerivedCaches(),
});
export const previewStockParticipationTransfer = defaultService.previewStockParticipationTransfer;
export const createStockParticipationTransfer = defaultService.createStockParticipationTransfer;
export const getStockParticipationTransfers = defaultService.getStockParticipationTransfers;
