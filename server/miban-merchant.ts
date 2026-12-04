import { assertD11CapabilityInTransaction, readD11CapabilitiesInTransaction } from "./miban-architecture-d11-capabilities";
import { assertD06AdmissionInTransaction } from "./miban-architecture-d06";
import { authorizeMibanD10ServiceInTransaction, assertMibanD10FullSupplierAccessInTransaction, assertMibanD10NewOrdersInTransaction } from "./miban-architecture-d10";
import { createHash } from "node:crypto";
import { getResolvedMibanLimitedProducts } from "./miban-product-basics";
import { readyD08Merchant } from "./miban-architecture-d08-runtime";
import { TRPCError } from "@trpc/server";
import { getDbTransactionConnection } from "./db";
import { publicProcedure as unscopedPublicProcedure, router } from "./_core/trpc";
import { mibanD09ScopeProcedure } from "./miban-architecture-d09-procedure";
const publicProcedure = unscopedPublicProcedure.concat(mibanD09ScopeProcedure);
import { mibanProtectedProcedure, readCurrentMibanActor } from "./miban-execution-identity";
import { supplierCatalog } from "../shared/miban-supplier";
import {
  merchantProfileSchema, merchantProfileInputSchema, merchantSaveProfileSchema,
  merchantProductSellerSchema, merchantOrderSellerSchema, merchantIdSchema,
  toPublicMibanSeller, unknownMibanSeller,
  type MibanMerchantProfileDTO, type MibanMerchantSaveInput, type MibanSellerDTO,
} from "../shared/miban-merchant";
import { MIBAN_MERCHANT_DDL } from "./miban-merchant-schema";
import { assertMibanD13NewOrdersAllowedInTransaction } from "./miban-architecture-d13";
import { hasMibanSupplierProfilesInTransaction } from "./miban-supplier-presence";

export interface MerchantSqlExecutor { execute(sql: string, values?: unknown[]): Promise<unknown> }
export interface MerchantTransactionConnection extends MerchantSqlExecutor {
  beginTransaction(): Promise<unknown>; commit(): Promise<unknown>; rollback(): Promise<unknown>; release?: () => void;
}
export type MerchantActor = { id: number; role: string };
export type MerchantConnectionFactory = () => Promise<MerchantTransactionConnection | null>;
const defaultConnection: MerchantConnectionFactory = () => getDbTransactionConnection();
const fail = (code: "FORBIDDEN" | "BAD_REQUEST" | "CONFLICT" | "PRECONDITION_FAILED", message: string): never => { throw new TRPCError({ code, message }); };
const forbidden = (): never => fail("FORBIDDEN", "无此商家档案或订单权限");
const unavailable = () => new TRPCError({ code: "PRECONDITION_FAILED", message: "商家基础设施尚未就绪，请平台完成迁移后重试" });
const missingTable = (error: unknown): boolean => !!error && typeof error === "object" && ("code" in error && error.code === "ER_NO_SUCH_TABLE" || "errno" in error && error.errno === 1146);
async function rows<T>(db: MerchantSqlExecutor, sql: string, values: unknown[] = []): Promise<T[]> {
  return ((await db.execute(sql, values)) as [T[], unknown])[0];
}
function parseJson(value: unknown): unknown { return typeof value === "string" ? JSON.parse(value) : value; }
async function transaction<T>(factory: MerchantConnectionFactory, work: (db: MerchantSqlExecutor) => Promise<T>): Promise<T> {
  const db = await factory();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "数据库不可用" });
  try { await db.beginTransaction(); const result = await work(db); await db.commit(); return result; }
  catch (error) { await db.rollback(); if (missingTable(error)) throw unavailable(); throw error; }
  finally { db.release?.(); }
}
/** Explicit mutation-only initializer. Call BEFORE a createOrder/wallet transaction, never from a query.
 * Empty DDL only; parent must execute the reviewed migration separately before production release. */
export async function ensureMibanMerchantInfrastructure(factory: MerchantConnectionFactory = defaultConnection): Promise<void> {
  const db = await factory();
  if (!db) throw unavailable();
  try { for (const statement of MIBAN_MERCHANT_DDL) await db.execute(statement); }
  finally { db.release?.(); }
}
async function currentAdmin(db: MerchantSqlExecutor, actor: MerchantActor, lock: boolean): Promise<void> {
  if (actor.role !== "super_admin") forbidden();
  const [user] = await rows<{ role: string }>(db, `SELECT role FROM users WHERE id=?${lock ? " FOR UPDATE" : ""}`, [actor.id]);
  if (user?.role !== "super_admin") forbidden();
}
async function currentSupplier(db: MerchantSqlExecutor, actor: MerchantActor, supplierId: number, historicalOrderId?: number): Promise<void> {
  actor = await readCurrentMibanActor(db, actor);
  const [supplier] = await rows<{ active: number }>(db, "SELECT id,active FROM miban_suppliers WHERE id=? FOR UPDATE", [supplierId]);
  if (!supplier?.active) forbidden();
  const [membership] = await rows<{ active: number }>(db, "SELECT active FROM miban_supplier_members WHERE supplier_id=? AND user_id=? FOR UPDATE", [supplierId, actor.id]);
  if (!membership?.active) forbidden();
  if (historicalOrderId !== undefined) {
    await authorizeMibanD10ServiceInTransaction(db, actor, String(supplierId), "aftersale", String(historicalOrderId));
    await assertD11CapabilityInTransaction(db, actor, String(supplierId), "aftersale");
  } else {
    await assertMibanD10FullSupplierAccessInTransaction(db, String(supplierId));
    await assertD11CapabilityInTransaction(db, actor, String(supplierId), "editBasics");
  }
}
async function profileDTO(db: MerchantSqlExecutor, supplierId: number, lock = false): Promise<MibanMerchantProfileDTO> {
  const [row] = await rows<{ version: number; profileJson: unknown; reviewedBy: number | null; reviewedAt: number | null }>(db,
    `SELECT version,profile_json AS profileJson,reviewed_by AS reviewedBy,reviewed_at AS reviewedAt FROM miban_merchant_profiles WHERE supplier_id=?${lock ? " FOR UPDATE" : ""}`, [supplierId]);
  if (!row) return { supplierId, profile: null, version: 0, reviewedBy: null, reviewedAt: null };
  // Never trust unvalidated persisted JSON as a public DTO.
  return { supplierId, profile: merchantProfileSchema.parse(parseJson(row.profileJson)), version: Number(row.version),
    reviewedBy: row.reviewedBy === null ? null : Number(row.reviewedBy), reviewedAt: row.reviewedAt === null ? null : Number(row.reviewedAt) };
}
async function supplierExists(db: MerchantSqlExecutor, supplierId: number, lock = false): Promise<{ active: number }> {
  const [supplier] = await rows<{ active: number }>(db, `SELECT id,active FROM miban_suppliers WHERE id=?${lock ? " FOR UPDATE" : ""}`, [supplierId]);
  if (!supplier) fail("BAD_REQUEST", "商家主体不存在");
  return supplier;
}
function validateProfileProductKeys(input: MibanMerchantSaveInput) {
  const allowed = new Set(supplierCatalog().products.map(product => product.productKey));
  if (input.profile.qualifications.some(item => item.productKeys.some(key => !allowed.has(key))))
    fail("BAD_REQUEST", "资质商品范围必须来自米伴真实商品目录");
}
export function createMibanMerchantService(dependencies: { connection?: MerchantConnectionFactory; ensureInfrastructure?: () => Promise<void>; now?: () => number } = {}) {
  const connection = dependencies.connection ?? defaultConnection;
  const now = dependencies.now ?? Date.now;
  return {
    async adminProfile(actor: MerchantActor, raw: unknown): Promise<MibanMerchantProfileDTO> {
      const input = merchantProfileInputSchema.parse(raw);
      return transaction(connection, async db => { await currentAdmin(db, actor, true); await supplierExists(db, input.supplierId); return profileDTO(db, input.supplierId); });
    },
    async myProfile(actor: MerchantActor, raw: unknown): Promise<MibanMerchantProfileDTO> {
      const input = merchantProfileInputSchema.parse(raw);
      return transaction(connection, async db => { await currentSupplier(db, actor, input.supplierId); return profileDTO(db, input.supplierId); });
    },
    async adminSaveProfile(actor: MerchantActor, raw: unknown): Promise<MibanMerchantProfileDTO> {
      const input = merchantSaveProfileSchema.parse(raw);
      validateProfileProductKeys(input);
      // Authorize before even mutation-only DDL, then authorize AGAIN under the transaction lock before any replay.
      const preflight = await connection();
      if (!preflight) throw unavailable();
      try { await currentAdmin(preflight, actor, false); } finally { preflight.release?.(); }
      await (dependencies.ensureInfrastructure ?? (() => readyD08Merchant(connection)))();
      return transaction(connection, async db => {
        await currentAdmin(db, actor, true);
        await supplierExists(db, input.supplierId, true);
        const key = `${actor.id}:${input.requestId}`;
        const hash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
        const [replay] = await rows<{ supplierId: number; inputHash: string; responseJson: unknown }>(db,
          "SELECT supplier_id AS supplierId,input_hash AS inputHash,response_json AS responseJson FROM miban_merchant_requests WHERE request_key=? FOR UPDATE", [key]);
        if (replay) {
          if (replay.inputHash !== hash || Number(replay.supplierId) !== input.supplierId) fail("CONFLICT", "requestId 已用于不同请求，请刷新后重试");
          return parseJson(replay.responseJson) as MibanMerchantProfileDTO;
        }
        const before = await profileDTO(db, input.supplierId, true);
        if (before.version !== input.expectedVersion) fail("CONFLICT", "档案版本已变化，请刷新后重新核验");
        const timestamp = now();
        const after: MibanMerchantProfileDTO = { supplierId: input.supplierId, profile: input.profile, version: before.version + 1,
          reviewedBy: input.profile.reviewStatus === "pending" ? null : actor.id,
          reviewedAt: input.profile.reviewStatus === "pending" ? null : timestamp };
        const values = [after.version, JSON.stringify(after.profile), after.reviewedBy, after.reviewedAt, actor.id, timestamp];
        if (before.version === 0) await db.execute("INSERT INTO miban_merchant_profiles (version,profile_json,reviewed_by,reviewed_at,updated_by,updated_at,supplier_id) VALUES (?,?,?,?,?,?,?)", [...values, input.supplierId]);
        else {
          const result = await db.execute("UPDATE miban_merchant_profiles SET version=?,profile_json=?,reviewed_by=?,reviewed_at=?,updated_by=?,updated_at=? WHERE supplier_id=? AND version=?", [...values, input.supplierId, input.expectedVersion]) as [{ affectedRows: number }, unknown];
          if (result[0].affectedRows !== 1) fail("CONFLICT", "档案版本已变化，请刷新后重新核验");
        }
        await db.execute("INSERT INTO miban_merchant_audits (supplier_id,actor_id,request_id,before_version,after_version,before_json,after_json,created_at) VALUES (?,?,?,?,?,?,?,?)",
          [input.supplierId, actor.id, input.requestId, before.version, after.version, JSON.stringify(before), JSON.stringify(after), timestamp]);
        await db.execute("INSERT INTO miban_merchant_requests (request_key,supplier_id,actor_id,request_id,input_hash,response_json,created_at) VALUES (?,?,?,?,?,?,?)",
          [key, input.supplierId, actor.id, input.requestId, hash, JSON.stringify(after), timestamp]);
        return after;
      });
    },
    async productSeller(raw: unknown): Promise<MibanSellerDTO> {
      const input = merchantProductSellerSchema.parse(raw);
      const product = supplierCatalog().products.find(item => item.productKey === input.productKey);
      if (!product) fail("BAD_REQUEST", "商品不在米伴公开商品目录");
      const seriesKey = product!.seriesKey;
      return transaction(connection, async db => {
        const [assignment] = await rows<{ supplierId: number | null }>(db, "SELECT supplier_id AS supplierId FROM miban_supplier_series WHERE series_key=?", [seriesKey]);
        if (assignment?.supplierId == null) return unknownMibanSeller("current_profile");
        const supplier = await supplierExists(db, Number(assignment.supplierId));
        let dto: MibanMerchantProfileDTO;
        try { dto = await profileDTO(db, Number(assignment.supplierId)); }
        catch (error) { if (!missingTable(error)) throw error; dto = { supplierId: Number(assignment.supplierId), profile: null, version: 0, reviewedBy: null, reviewedAt: null }; }
        return toPublicMibanSeller(dto, !!supplier.active, now(), input.productKey);
      });
    },
    async orderSeller(actor: MerchantActor, raw: unknown): Promise<MibanSellerDTO> {
      const input = merchantOrderSellerSchema.parse(raw);
      return transaction(connection, async db => {
        // Snapshot supplier is read without acquiring an order lock first (supplier->order lock order).
        let snapshot: { supplierId: number | null; sellerJson: unknown } | undefined;
        try { [snapshot] = await rows(db, "SELECT supplier_id AS supplierId,seller_json AS sellerJson FROM miban_order_sellers WHERE order_id=?", [input.orderId]); }
        catch (error) { if (!missingTable(error)) throw error; }
        let elevated = false;
        if (actor.role === "super_admin") { await currentAdmin(db, actor, true); elevated = true; }
        else if (snapshot?.supplierId != null) {
          const [owner] = await rows<{ userId: number }>(db, "SELECT userId FROM miban_orders WHERE id=?", [input.orderId]);
          if (owner?.userId !== actor.id) { await currentSupplier(db, actor, Number(snapshot.supplierId), input.orderId); elevated = true; }
        }
        const [order] = await rows<{ userId: number }>(db, "SELECT userId FROM miban_orders WHERE id=? FOR UPDATE", [input.orderId]);
        if (!order || !elevated && order.userId !== actor.id) forbidden();
        return snapshot ? sanitizeSellerSnapshot(parseJson(snapshot.sellerJson)) : unknownMibanSeller();
      });
    },
  };
}
/** Explicit field reconstruction prevents persisted JSON extensions leaking via any order API. */
function sanitizeSellerSnapshot(raw: unknown): MibanSellerDTO {
  if (!raw || typeof raw !== "object") throw unavailable();
  const seller = raw as MibanSellerDTO;
  const result = unknownMibanSeller("order_snapshot");
  return { ...result, supplierId: seller.supplierId, status: seller.status, legalName: seller.legalName,
    entityType: seller.entityType, businessAddress: seller.businessAddress,
    aftersalesContact: seller.aftersalesContact ? { name: seller.aftersalesContact.name, phone: seller.aftersalesContact.phone, email: seller.aftersalesContact.email, serviceHours: seller.aftersalesContact.serviceHours } : null,
    qualifications: (seller.qualifications ?? []).map(({ name, validFrom, validUntil }) => ({ name, validFrom, validUntil })),
    profileVersion: seller.profileVersion, capturedAt: seller.capturedAt, message: seller.message };
}
/** D01: same-executor current assignment/profile gate; no DDL or ownership inference.
 * D10 must compose its stop-new-orders guard here after the supplier lock.
 * Historical reads/manual reconciliation MUST NOT call this new-trade-only gate. */
export async function assertMibanNewTradeSellerInTransaction(db: MerchantSqlExecutor, seriesKey: string, productKeys: string[]): Promise<MibanSellerDTO> {
  const catalog = supplierCatalog().products;
  if (!productKeys.length || productKeys.some(key => catalog.find(item => item.productKey === key)?.seriesKey !== seriesKey))
    fail("BAD_REQUEST", "商品与可信销售系列不一致");
  // Global current catalog -> all series -> all suppliers, before any SKU stock lock.
  // D16/inventory use this same hierarchy; never acquire another merchant after SKU.
  await getResolvedMibanLimitedProducts(db, true);
  await rows(db, "SELECT series_key AS seriesKey,CAST(supplier_id AS CHAR) AS supplierId FROM miban_supplier_series ORDER BY series_key FOR UPDATE");
  const suppliers = await rows(db, "SELECT CAST(id AS CHAR) AS id,active FROM miban_suppliers ORDER BY id FOR UPDATE");
  const assignments = await rows<{ supplierId: number | null }>(db,
    "SELECT supplier_id AS supplierId FROM miban_supplier_series WHERE series_key=? FOR UPDATE", [seriesKey]);
  // 旧站点尚未录入任何卖家档案：保留历史直营成交，订单卖家显示为待确认。
  // 只要存在卖家档案，系列未归属或停用仍然严格拒绝新交易。
  if (assignments.length !== 1 || assignments[0].supplierId == null) {
    if (suppliers.length === 0) return unknownMibanSeller();
    fail("PRECONDITION_FAILED", "法定卖家待确认，暂不接受新交易；旧单仍可人工核对");
  }
  const supplierId = merchantIdSchema.parse(Number(assignments[0].supplierId));
  const supplier = await supplierExists(db, supplierId, true);
  await assertMibanD10NewOrdersInTransaction(db, String(supplierId));
  await assertD06AdmissionInTransaction(db, String(supplierId));
  await assertMibanD13NewOrdersAllowedInTransaction(db, String(supplierId));
  const dto = await profileDTO(db, supplierId, true);
  const timestamp = Date.now();
  const relevant = productKeys.map(key => toPublicMibanSeller(dto, !!supplier.active, timestamp, key));
  if (relevant.some(item => item.status !== "verified" || !item.legalName))
    fail("PRECONDITION_FAILED", "销售商家停用、未有效核验或资质无效，暂不接受新交易");
  return { ...relevant[0], source: "order_snapshot", capturedAt: timestamp,
    qualifications: dto.profile!.qualifications
      .filter(item => !item.productKeys.length || productKeys.some(key => item.productKeys.includes(key)))
      .map(({ name, validFrom, validUntil }) => ({ name, validFrom, validUntil })) };
}
/** Must run on the caller's SAME physical createOrder transaction, AFTER A's immutable order_scope INSERT.
 * ingredients are NOT used to infer supplier ownership. Only stable allowlisted product keys constrain qualifications. */
export async function snapshotMibanOrderSeller(db: MerchantSqlExecutor, orderId: number, ingredients: unknown, actorId: number): Promise<void> {
  merchantIdSchema.parse(orderId); merchantIdSchema.parse(actorId);
  const [scope] = await rows<{ supplierId: number | null; seriesKey: string }>(db, "SELECT supplier_id AS supplierId,series_key AS seriesKey FROM miban_supplier_order_scope WHERE order_id=? FOR UPDATE", [orderId]);
  let lines: unknown;
  try { lines = parseJson(ingredients); } catch { fail("BAD_REQUEST", "订单商品资料无效"); }
  const catalog = supplierCatalog().products;
  const keys = Array.isArray(lines) ? Array.from(new Set(lines.flatMap(line => line && typeof line === "object" && "productKey" in line && typeof line.productKey === "string" ? [line.productKey] : []))) : [];
  const limited = keys.filter(key => catalog.some(item => item.productKey === key));
  if (!scope && limited.length) fail("PRECONDITION_FAILED", "必须先保存可信订单商家归属快照");
  if (scope && (!limited.length || limited.length !== keys.length || limited.some(key => catalog.find(item => item.productKey === key)?.seriesKey !== scope.seriesKey)))
    fail("BAD_REQUEST", "商品与可信订单系列归属不一致");
  // 旧站点没有卖家档案时只保留系列作用域，订单卖家保持“待确认”；
  // 一旦配置卖家，下面的当前卖家与快照一致性校验继续严格生效。
  if (!scope || scope.supplierId == null) {
    if (await hasMibanSupplierProfilesInTransaction(db))
      fail("PRECONDITION_FAILED", "新交易必须保存明确有效的法定卖家归属，不能使用待确认例外");
    return;
  }
  const seller = await assertMibanNewTradeSellerInTransaction(db, scope.seriesKey, limited);
  if (seller.supplierId !== Number(scope.supplierId))
    fail("CONFLICT", "当前卖家与原事务归属不一致，请重新确认");
  const timestamp = seller.capturedAt!;
  // Intentionally INSERT, never UPSERT/UPDATE: duplicate order_id rejects and rolls back the caller transaction.
  await db.execute("INSERT INTO miban_order_sellers (order_id,supplier_id,seller_json,actor_id,captured_at) VALUES (?,?,?,?,?)", [orderId, seller.supplierId, JSON.stringify(seller), actorId, timestamp]);
}
/** Internal batch helper. Parent MUST filter/authorize orderIds first; never expose this helper as a public query. */
export async function readMibanOrderSellers(orderIds: number[], db: MerchantSqlExecutor): Promise<Map<number, MibanSellerDTO>> {
  const ids = Array.from(new Set(orderIds.map(id => merchantIdSchema.parse(id))));
  const result = new Map<number, MibanSellerDTO>();
  for (const id of ids) result.set(id, unknownMibanSeller());
  for (let offset = 0; offset < ids.length; offset += 100) {
    const chunk = ids.slice(offset, offset + 100);
    let data: { orderId: number; sellerJson: unknown }[];
    try { data = await rows(db, `SELECT order_id AS orderId,seller_json AS sellerJson FROM miban_order_sellers WHERE order_id IN (${chunk.map(() => "?").join(",")})`, chunk); }
    catch (error) { if (missingTable(error)) continue; throw error; }
    for (const row of data) result.set(Number(row.orderId), sanitizeSellerSnapshot(parseJson(row.sellerJson)));
  }
  return result;
}
export function createMibanMerchantRouter(dependencies: Parameters<typeof createMibanMerchantService>[0] = {}) {
  const service = createMibanMerchantService(dependencies);
  return router({
    adminProfile: mibanProtectedProcedure.input(merchantProfileInputSchema).query(({ ctx, input }) => service.adminProfile(ctx.user, input)),
    adminSaveProfile: mibanProtectedProcedure.input(merchantSaveProfileSchema).mutation(({ ctx, input }) => service.adminSaveProfile(ctx.user, input)),
    myProfile: mibanProtectedProcedure.input(merchantProfileInputSchema).query(({ ctx, input }) => service.myProfile(ctx.user, input)),
    productSeller: publicProcedure.input(merchantProductSellerSchema).query(({ input }) => service.productSeller(input)),
    orderSeller: mibanProtectedProcedure.input(merchantOrderSellerSchema).query(({ ctx, input }) => service.orderSeller(ctx.user, input)),
  });
}
/** Parent mounts root mibanMerchant, preserving the preexisting unrelated root merchant router. */
export const mibanMerchantRouter = createMibanMerchantRouter();
