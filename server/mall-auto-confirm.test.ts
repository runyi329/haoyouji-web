import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  AUTO_CONFIRM_DAYS,
  autoConfirmDeadline,
  autoConfirmRemainingDays,
  mysqlBeijingIso,
} from "../shared/auto-confirm";
import { runMallAutoConfirmation } from "./mall-auto-confirm";

describe("全商城 15 天自动确认收货", () => {
  it("统一使用 15 天，倒计时按剩余天数向上取整", () => {
    expect(AUTO_CONFIRM_DAYS).toBe(15);
    const shippedAt = new Date("2026-12-01T00:00:00.000Z");
    expect(autoConfirmDeadline(shippedAt)?.toISOString()).toBe("2026-12-16T00:00:00.000Z");
    expect(autoConfirmRemainingDays(shippedAt, new Date("2026-12-01T00:00:00.000Z"))).toBe(15);
    expect(autoConfirmRemainingDays(shippedAt, new Date("2026-12-10T12:00:00.000Z"))).toBe(6);
    expect(autoConfirmRemainingDays(shippedAt, new Date("2026-12-20T00:00:00.000Z"))).toBe(0);
  });

  it("MySQL 北京时间序列化成 Z 时不会多算 8 小时", () => {
    // 数据库北京时间 2026-12-09 10:46，JSON 序列化常变成 ...10:46Z
    const shipped = "2026-12-09T10:46:14.000Z";
    const now = new Date("2026-12-09T03:08:00.000Z"); // 北京时间 11:08
    expect(autoConfirmRemainingDays(shipped, now)).toBe(15);
  });

  it("SQL NOW() 返回的 Date 按北京时间序列化后倒计时仍为 15 天", () => {
    // mysql2 把北京时间 2026-12-09 10:46 读成 10:46Z；直接下发 Date 会多算 8 小时。
    const shipped = mysqlBeijingIso(new Date("2026-12-09T10:46:14.000Z"));
    expect(shipped).toBe("2026-12-09T10:46:14+08:00");
    const now = new Date("2026-12-09T03:08:00.000Z"); // 北京时间 11:08
    expect(autoConfirmRemainingDays(shipped as string, now)).toBe(15);
  });

  it("旺咔逐单完成并自动结算，紫鼎/牙伴/积分兑换保持批量完成", async () => {
    const executed: Array<{ sql: string; params?: any[] }> = [];
    const settleDistribution = vi.fn(async () => ({ orderId: 101, settledLines: 1 }));
    const result = await runMallAutoConfirmation({
      connectionFactory: async () => ({
        execute: async (query: string, params?: any[]) => {
          executed.push({ sql: query, params });
          if (query.startsWith("SELECT id FROM wangka_orders")) return [[{ id: 101 }, { id: 102 }]];
          return [{ affectedRows: 1 }];
        },
      }),
      settleDistribution,
    });
    const candidateSql = executed.find((item) => item.sql.startsWith("SELECT id FROM wangka_orders"))?.sql || "";
    expect(candidateSql).toContain("INTERVAL 15 DAY");
    expect(candidateSql).toContain("shipped_at IS NOT NULL");
    expect(candidateSql).toContain("LIMIT 200");
    const wangkaUpdates = executed.filter((item) => item.sql.startsWith("UPDATE wangka_orders"));
    expect(wangkaUpdates.map((item) => item.params)).toEqual([[101], [102]]);
    expect(settleDistribution).toHaveBeenCalledTimes(2);
    expect(settleDistribution).toHaveBeenNthCalledWith(1, 101);
    expect(settleDistribution).toHaveBeenNthCalledWith(2, 102);
    for (const sql of executed.filter((item) => /UPDATE (ziding_orders|shop_order|points_redeem_orders)/.test(item.sql)).map((item) => item.sql)) {
      expect(sql).toContain("INTERVAL 15 DAY");
      expect(sql.includes("shipped_at IS NOT NULL") || sql.includes("shippedAt IS NOT NULL")).toBe(true);
    }
    expect(result).toEqual({ wangka: 2, ziding: 1, yaban: 1, redeem: 1, settled: 2, skipped: [] });
  });

  it("只有本次真正更新成功的旺咔订单才结算", async () => {
    const settleDistribution = vi.fn(async () => ({ orderId: 101, settledLines: 1 }));
    const result = await runMallAutoConfirmation({
      connectionFactory: async () => ({
        execute: async (query: string) => {
          if (query.startsWith("SELECT id FROM wangka_orders")) return [[{ id: 101 }, { id: 102 }]];
          if (query.startsWith("UPDATE wangka_orders")) return [{ affectedRows: 0 }];
          return [{ affectedRows: 0 }];
        },
      }),
      settleDistribution,
    });
    expect(result.wangka).toBe(0);
    expect(result.settled).toBe(0);
    expect(settleDistribution).not.toHaveBeenCalled();
  });

  it("结算失败不回退自动完成，仍可手动补结算", async () => {
    const result = await runMallAutoConfirmation({
      connectionFactory: async () => ({
        execute: async (query: string) => {
          if (query.startsWith("SELECT id FROM wangka_orders")) return [[{ id: 101 }]];
          return [{ affectedRows: 1 }];
        },
      }),
      settleDistribution: async () => { throw new Error("结算库暂时不可用"); },
    });
    expect(result).toEqual({ wangka: 1, ziding: 1, yaban: 1, redeem: 1, settled: 0, skipped: [] });
  });

  it("单个商城表异常时跳过，不影响其他商城", async () => {
    const result = await runMallAutoConfirmation({
      connectionFactory: async () => ({
        execute: async (query: string) => {
          if (query.startsWith("SELECT id FROM wangka_orders")) return [[]];
          if (query.startsWith("UPDATE ziding_orders")) throw new Error("table missing");
          return [{ affectedRows: 2 }];
        },
      }),
    });
    expect(result.skipped).toEqual(["紫鼎"]);
    expect(result.wangka).toBe(0);
    expect(result.yaban).toBe(2);
    expect(result.redeem).toBe(2);
  });

  it("发货组件与各商城后台都展示两种发货方式和倒计时", () => {
    const root = resolve(__dirname, "..");
    const waybill = readFileSync(resolve(root, "client/src/components/waybill/WaybillScanField.tsx"), "utf8");
    expect(waybill).toContain("两种发货方式");
    expect(waybill).toContain("无需物流，直接发货");
    expect(waybill).toContain("发货后 15 天自动确认收货");

    for (const file of [
      "client/src/pages/wangka/WangkaAdmin.tsx",
      "client/src/pages/yaban/YabanShopAdminOrders.tsx",
      "client/src/pages/ziding/ZidingApp.tsx",
      "client/src/pages/admin/AdminRedeemOrders.tsx",
      "client/src/pages/miban/UnifiedAdmin.tsx",
    ]) {
      const source = readFileSync(resolve(root, file), "utf8");
      expect(source).toContain("AutoConfirmCountdown");
    }
  });
});
