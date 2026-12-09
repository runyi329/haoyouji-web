import { describe, expect, it } from "vitest";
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

  it("对旺咔、紫鼎、牙伴、积分兑换执行 15 天已发货订单完成", async () => {
    const executed: string[] = [];
    const result = await runMallAutoConfirmation({
      connectionFactory: async () => ({
        execute: async (query: string) => {
          executed.push(query);
          return [{ affectedRows: 1 }];
        },
      }),
    });
    expect(executed).toHaveLength(4);
    for (const sql of executed.slice(0, 3)) {
      expect(sql).toContain("INTERVAL 15 DAY");
      expect(sql).toContain("shipped_at IS NOT NULL");
    }
    expect(executed[3]).toContain("INTERVAL 15 DAY");
    expect(executed[3]).toContain("shippedAt IS NOT NULL");
    expect(executed[3]).toContain("updatedAt=NOW()");
    expect(result).toMatchObject({ wangka: 1, ziding: 1, yaban: 1, redeem: 1, skipped: [] });
  });

  it("单个商城表异常时跳过，不影响其他商城", async () => {
    let index = 0;
    const result = await runMallAutoConfirmation({
      connectionFactory: async () => ({
        execute: async () => {
          index += 1;
          if (index === 2) throw new Error("table missing");
          return [{ affectedRows: 2 }];
        },
      }),
    });
    expect(result.skipped).toEqual(["紫鼎"]);
    expect(result.wangka).toBe(2);
    expect(result.yaban).toBe(2);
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
