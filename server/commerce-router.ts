/**
 * 统一订单中心管理接口：米伴平台与门店成员按权限读取 commerce_orders。
 * 旧 miban_orders / wangka_orders 仍是履约写入源，这里提供跨门店汇总视图。
 */
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "./_core/trpc";
import { getDbConnection } from "./db";
import {
  backfillCommerceOrders,
  commerceLegacyUrl,
  ensureCommerceOrderInfrastructure,
} from "./commerce-orders";

type DbConn = any;

function toInt(value: unknown): number {
  return Number.parseInt(String(value ?? 0), 10) || 0;
}

function parseJson(value: unknown): any {
  if (value == null) return null;
  if (typeof value === "string") {
    try { return JSON.parse(value); } catch { return null; }
  }
  return value;
}

async function allowedStoreIds(user: any): Promise<number[] | null> {
  if (String(user?.role || "") === "super_admin") return null;
  const userId = toInt(user?.id);
  if (!userId) return [];
  const conn = await getDbConnection();
  if (!conn) return [];
  try {
    const [rows] = await conn.execute(
      `SELECT store_id FROM commerce_store_members WHERE user_id=? AND active=1`,
      [userId]
    );
    return (Array.isArray(rows) ? rows : []).map((row: any) => toInt(row.store_id)).filter((id) => id > 0);
  } finally {
    try { await conn.end(); } catch {}
  }
}

function buildWhere(input: {
  storeKey?: string;
  status?: string;
  source?: string;
  search?: string;
  storeIds: number[] | null;
}, includeStatus = true): { sql: string; params: any[] } {
  const clauses: string[] = [];
  const params: any[] = [];
  if (input.storeKey && input.storeKey !== "all") {
    clauses.push("cs.store_key=?");
    params.push(input.storeKey);
  }
  if (includeStatus && input.status && input.status !== "all") {
    clauses.push("co.status=?");
    params.push(input.status);
  }
  if (input.source && input.source !== "all") {
    clauses.push("co.source=?");
    params.push(input.source);
  }
  if (input.search) {
    clauses.push("(co.global_order_no LIKE ? OR co.legacy_order_no LIKE ? OR co.receiver_name LIKE ? OR co.receiver_phone LIKE ?)");
    const like = `%${input.search}%`;
    params.push(like, like, like, like);
  }
  if (input.storeIds) {
    if (!input.storeIds.length) clauses.push("1=0");
    else {
      clauses.push(`co.store_id IN (${input.storeIds.map(() => "?").join(",")})`);
      params.push(...input.storeIds);
    }
  }
  return { sql: clauses.length ? `WHERE ${clauses.join(" AND ")}` : "", params };
}

const commerceAdminProcedure = protectedProcedure.use(async ({ ctx, next }) => {
  const user: any = ctx.user;
  const userId = toInt(user?.id);
  if (!userId) throw new TRPCError({ code: "UNAUTHORIZED", message: "请先登录" });
  await ensureCommerceOrderInfrastructure();
  if (String(user?.role || "") === "super_admin") return next();
  const conn = await getDbConnection();
  if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "统一订单权限暂不可核验" });
  try {
    const [rows] = await conn.execute(
      `SELECT 1 FROM commerce_store_members WHERE user_id=? AND active=1 LIMIT 1`,
      [userId]
    );
    if (!(rows as any[])[0]) throw new TRPCError({ code: "FORBIDDEN", message: "当前账号没有统一订单中心权限" });
  } finally {
    try { await conn.end(); } catch {}
  }
  return next();
});

export const commerceRouter = router({
  stores: commerceAdminProcedure.query(async ({ ctx }) => {
    await ensureCommerceOrderInfrastructure();
    const conn = await getDbConnection();
    if (!conn) return [];
    try {
      const storeIds = await allowedStoreIds(ctx.user);
      const where = storeIds ? `WHERE s.id IN (${storeIds.map(() => "?").join(",") || "0"})` : "";
      const [rows] = await conn.execute(
        `SELECT s.id, s.store_key, s.name, s.order_prefix, s.active, s.sort_order,
                s.owner_user_id, u.name AS owner_name,
                (SELECT COUNT(*) FROM commerce_orders co WHERE co.store_id=s.id) AS order_count
         FROM commerce_stores s LEFT JOIN users u ON u.id=s.owner_user_id
         ${where} ORDER BY s.sort_order, s.id`,
        storeIds || []
      );
      return (Array.isArray(rows) ? rows : []).map((row: any) => ({
        id: toInt(row.id),
        storeKey: String(row.store_key || ""),
        name: String(row.name || ""),
        orderPrefix: String(row.order_prefix || ""),
        active: toInt(row.active) === 1,
        ownerUserId: row.owner_user_id == null ? null : toInt(row.owner_user_id),
        ownerName: row.owner_name == null ? "" : String(row.owner_name),
        orderCount: toInt(row.order_count),
      }));
      } finally {
        try { await conn.end(); } catch {}
      }
    }),

  createStore: commerceAdminProcedure
    .input(z.object({
      storeKey: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{2,31}$/),
      name: z.string().trim().min(1).max(80),
      ownerUserId: z.number().int().positive().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      if (String((ctx.user as any)?.role || "") !== "super_admin") {
        throw new TRPCError({ code: "FORBIDDEN", message: "仅平台管理员可新增门店" });
      }
      await ensureCommerceOrderInfrastructure();
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "门店服务暂不可用" });
      try {
        await conn.beginTransaction();
        const [existing] = await conn.execute(
          "SELECT id FROM commerce_stores WHERE store_key=? LIMIT 1 FOR UPDATE",
          [input.storeKey]
        );
        if ((existing as any[])[0]) throw new TRPCError({ code: "CONFLICT", message: "门店标识已存在" });
        const ownerUserId = input.ownerUserId ?? toInt((ctx.user as any)?.id);
        const [ownerRows] = await conn.execute(
          "SELECT id,name FROM users WHERE id=? LIMIT 1",
          [ownerUserId]
        );
        if (!(ownerRows as any[])[0]) throw new TRPCError({ code: "BAD_REQUEST", message: "管理员账号不存在" });
        const basePrefix = input.storeKey.replace(/[^a-z0-9]/g, "").slice(0, 4).toUpperCase() || "ST";
        const [prefixRows] = await conn.execute("SELECT order_prefix FROM commerce_stores");
        const usedPrefixes = new Set((prefixRows as any[]).map(row => String(row.order_prefix || "")));
        let orderPrefix = basePrefix;
        let suffix = 2;
        while (usedPrefixes.has(orderPrefix)) {
          orderPrefix = `${basePrefix.slice(0, 6)}${suffix}`.slice(0, 8);
          suffix += 1;
        }
        const [sortRows] = await conn.execute(
          "SELECT COALESCE(MAX(sort_order),0)+1 AS next_sort FROM commerce_stores"
        );
        const [result] = await conn.execute(
          "INSERT INTO commerce_stores (store_key,name,order_prefix,owner_user_id,active,sort_order) VALUES (?,?,?,?,1,?)",
          [input.storeKey, input.name, orderPrefix, ownerUserId, toInt((sortRows as any[])[0]?.next_sort)]
        );
        await conn.commit();
        return { ok: true, id: toInt((result as any).insertId), storeKey: input.storeKey, orderPrefix };
      } catch (error) {
        try { await conn.rollback(); } catch {}
        throw error;
      } finally {
        try { await conn.end(); } catch {}
      }
    }),

  orders: commerceAdminProcedure
    .input(z.object({
      storeKey: z.string().trim().max(32).optional().default("all"),
      status: z.string().trim().max(24).optional().default("all"),
      source: z.enum(["all", "miban", "wangka"]).optional().default("all"),
      search: z.string().trim().max(80).optional().default(""),
      page: z.number().int().min(1).max(10000).optional().default(1),
      pageSize: z.number().int().min(5).max(100).optional().default(20),
    }))
    .query(async ({ ctx, input }) => {
      await ensureCommerceOrderInfrastructure();
      const storeIds = await allowedStoreIds(ctx.user);
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "统一订单数据库连接不可用" });
      try {
        const baseWhere = buildWhere(input, false);
        const where = buildWhere(input, true);
        const [countRows] = await conn.execute(
          `SELECT COUNT(*) AS total FROM commerce_orders co JOIN commerce_stores cs ON cs.id=co.store_id ${where.sql}`,
          where.params
        );
        const total = toInt((countRows as any[])[0]?.total);
        const pageSize = input.pageSize;
        const maxPage = Math.max(1, Math.ceil(total / pageSize));
        const page = Math.min(input.page, maxPage);
        const offset = (page - 1) * pageSize;
        const [rows] = await conn.execute(
          `SELECT co.*, cs.store_key, cs.name AS store_name, cs.order_prefix,
                  DATE_FORMAT(co.created_at,'%Y-%m-%d %H:%i:%s') AS created_at_text,
                  DATE_FORMAT(co.paid_at,'%Y-%m-%d %H:%i:%s') AS paid_at_text,
                  DATE_FORMAT(co.shipped_at,'%Y-%m-%d %H:%i:%s') AS shipped_at_text,
                  DATE_FORMAT(co.completed_at,'%Y-%m-%d %H:%i:%s') AS completed_at_text
           FROM commerce_orders co JOIN commerce_stores cs ON cs.id=co.store_id
           ${where.sql}
           ORDER BY co.created_at DESC, co.id DESC
           LIMIT ${pageSize} OFFSET ${offset}`,
          where.params
        );
        const orders = (Array.isArray(rows) ? rows : []).map((row: any) => ({
          id: toInt(row.id),
          globalOrderNo: String(row.global_order_no || ""),
          storeKey: String(row.store_key || ""),
          storeName: String(row.store_name || ""),
          orderPrefix: String(row.order_prefix || ""),
          source: String(row.source || ""),
          sourceOrderId: toInt(row.source_order_id),
          legacyOrderNo: String(row.legacy_order_no || ""),
          status: String(row.status || ""),
          sourceStatus: String(row.source_status || ""),
          totalCny: Number(row.total_cny || 0),
          itemCount: toInt(row.item_count),
          items: parseJson(row.items_json) || [],
          walletPayments: parseJson(row.wallet_payments_json) || [],
          walletDeductCny: Number(row.wallet_deduct_cny || 0),
          walletDeductUsdt: Number(row.wallet_deduct_usdt || 0),
          receiverName: String(row.receiver_name || ""),
          receiverPhone: String(row.receiver_phone || ""),
          receiverAddress: String(row.receiver_address || ""),
          trackingNo: String(row.tracking_no || ""),
          trackingCompany: String(row.tracking_company || ""),
          buyerNote: String(row.buyer_note || ""),
          adminNote: String(row.admin_note || ""),
          createdAt: String(row.created_at_text || ""),
          paidAt: String(row.paid_at_text || ""),
          shippedAt: String(row.shipped_at_text || ""),
          completedAt: String(row.completed_at_text || ""),
          legacyUrl: commerceLegacyUrl(String(row.source || ""), toInt(row.source_order_id)),
        }));

        const [statusRows] = await conn.execute(
          `SELECT co.status, COUNT(*) AS count FROM commerce_orders co JOIN commerce_stores cs ON cs.id=co.store_id
           ${baseWhere.sql} GROUP BY co.status`,
          baseWhere.params
        );
        const statusCounts: Record<string, number> = {
          all: 0, pending: 0, confirmed: 0, packing: 0, shipped: 0, delivered: 0, cancelled: 0,
        };
        for (const row of Array.isArray(statusRows) ? statusRows : []) {
          const key = String((row as any).status || "");
          const count = toInt((row as any).count);
          statusCounts[key] = count;
          statusCounts.all += count;
        }
        const [storeRows] = await conn.execute(
          `SELECT cs.store_key, cs.name, COUNT(co.id) AS count
           FROM commerce_stores cs
           LEFT JOIN commerce_orders co ON co.store_id=cs.id
           ${baseWhere.sql.replace(/^WHERE /, "WHERE ").replace(/cs\.store_key=\?/g, "cs.store_key=?")}
           GROUP BY cs.id, cs.store_key, cs.name ORDER BY cs.sort_order, cs.id`,
          baseWhere.params
        );
        const storeCounts = (Array.isArray(storeRows) ? storeRows : []).map((row: any) => ({
          storeKey: String(row.store_key || ""),
          name: String(row.name || ""),
          count: toInt(row.count),
        }));
        return { orders, total, page, pageSize, statusCounts, storeCounts };
      } finally {
        try { await conn.end(); } catch {}
      }
    }),

  orderDetail: commerceAdminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      await ensureCommerceOrderInfrastructure();
      const storeIds = await allowedStoreIds(ctx.user);
      const conn = await getDbConnection();
      if (!conn) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "统一订单数据库连接不可用" });
      try {
        const [rows] = await conn.execute(
          `SELECT co.*, cs.store_key, cs.name AS store_name,
                  DATE_FORMAT(co.created_at,'%Y-%m-%d %H:%i:%s') AS created_at_text,
                  DATE_FORMAT(co.paid_at,'%Y-%m-%d %H:%i:%s') AS paid_at_text,
                  DATE_FORMAT(co.shipped_at,'%Y-%m-%d %H:%i:%s') AS shipped_at_text,
                  DATE_FORMAT(co.completed_at,'%Y-%m-%d %H:%i:%s') AS completed_at_text
           FROM commerce_orders co JOIN commerce_stores cs ON cs.id=co.store_id
           WHERE co.id=? ${storeIds ? `AND co.store_id IN (${storeIds.map(() => "?").join(",") || "0"})` : ""}
           LIMIT 1`,
          [input.id, ...(storeIds || [])]
        );
        const row = (rows as any[])[0];
        if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "订单不存在或无权查看" });
        const [eventRows] = await conn.execute(
          `SELECT id, event_type, from_status, to_status, actor_user_id, payload_json,
                  DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s') AS created_at_text
           FROM commerce_order_events WHERE commerce_order_id=? ORDER BY id ASC LIMIT 200`,
          [input.id]
        );
        const [paymentRows] = await conn.execute(
          `SELECT id, provider, asset_code, amount, cny_value, status, idempotency_key, external_ref,
                  DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s') AS created_at_text
           FROM commerce_payment_records WHERE commerce_order_id=? ORDER BY id ASC`,
          [input.id]
        );
        const [reservationRows] = await conn.execute(
          `SELECT id, product_key, sku_id, quantity, status,
                  DATE_FORMAT(created_at,'%Y-%m-%d %H:%i:%s') AS created_at_text
           FROM commerce_inventory_reservations WHERE commerce_order_id=? ORDER BY id ASC`,
          [input.id]
        );
        return {
          order: {
            id: toInt(row.id),
            globalOrderNo: String(row.global_order_no || ""),
            storeKey: String(row.store_key || ""),
            storeName: String(row.store_name || ""),
            source: String(row.source || ""),
            sourceOrderId: toInt(row.source_order_id),
            legacyOrderNo: String(row.legacy_order_no || ""),
            status: String(row.status || ""),
            sourceStatus: String(row.source_status || ""),
            totalCny: Number(row.total_cny || 0),
            itemCount: toInt(row.item_count),
            items: parseJson(row.items_json) || [],
            walletPayments: parseJson(row.wallet_payments_json) || [],
            walletDeductCny: Number(row.wallet_deduct_cny || 0),
            walletDeductUsdt: Number(row.wallet_deduct_usdt || 0),
            receiverName: String(row.receiver_name || ""),
            receiverPhone: String(row.receiver_phone || ""),
            receiverAddress: String(row.receiver_address || ""),
            trackingNo: String(row.tracking_no || ""),
            trackingCompany: String(row.tracking_company || ""),
            buyerNote: String(row.buyer_note || ""),
            adminNote: String(row.admin_note || ""),
            createdAt: String(row.created_at_text || ""),
            paidAt: String(row.paid_at_text || ""),
            shippedAt: String(row.shipped_at_text || ""),
            completedAt: String(row.completed_at_text || ""),
            legacyUrl: commerceLegacyUrl(String(row.source || ""), toInt(row.source_order_id)),
          },
          events: (Array.isArray(eventRows) ? eventRows : []).map((event: any) => ({
            id: toInt(event.id),
            eventType: String(event.event_type || ""),
            fromStatus: String(event.from_status || ""),
            toStatus: String(event.to_status || ""),
            actorUserId: event.actor_user_id == null ? null : toInt(event.actor_user_id),
            payload: parseJson(event.payload_json),
            createdAt: String(event.created_at_text || ""),
          })),
          payments: (Array.isArray(paymentRows) ? paymentRows : []).map((payment: any) => ({
            id: toInt(payment.id),
            provider: String(payment.provider || ""),
            assetCode: String(payment.asset_code || ""),
            amount: String(payment.amount || "0"),
            cnyValue: Number(payment.cny_value || 0),
            status: String(payment.status || ""),
            idempotencyKey: String(payment.idempotency_key || ""),
            externalRef: payment.external_ref ? String(payment.external_ref) : null,
            createdAt: String(payment.created_at_text || ""),
          })),
          reservations: (Array.isArray(reservationRows) ? reservationRows : []).map((reservation: any) => ({
            id: toInt(reservation.id),
            productKey: String(reservation.product_key || ""),
            skuId: String(reservation.sku_id || ""),
            quantity: toInt(reservation.quantity),
            status: String(reservation.status || ""),
            createdAt: String(reservation.created_at_text || ""),
          })),
        };
      } finally {
        try { await conn.end(); } catch {}
      }
    }),

  backfill: commerceAdminProcedure.mutation(async ({ ctx }) => {
    if (String((ctx.user as any)?.role || "") !== "super_admin") {
      throw new TRPCError({ code: "FORBIDDEN", message: "仅系统管理员可回填统一订单" });
    }
    await ensureCommerceOrderInfrastructure();
    return backfillCommerceOrders();
  }),
});
