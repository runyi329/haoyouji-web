import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

describe("Miban global order management includes Wangka orders", () => {
  it("merges Wangka orders into the platform all-orders query", () => {
    const miban = source("../server/miban.ts");
    expect(miban).toContain("getWangkaOrdersForGlobalAdmin");
    expect(miban).toContain("FROM wangka_orders o");
    expect(miban).toContain("const wangkaOrders = await getWangkaOrdersForGlobalAdmin(conn)");
    expect(miban).toContain("[...mibanOrders, ...wangkaOrders]");
    expect(miban).toContain('refund_requested: "confirmed"');
    expect(miban).toContain("export_id: `wangka-${order.id}`");
  });

  it("shows the Wangka source and keeps Miban-only actions away from Wangka rows", () => {
    const ui = source("../client/src/pages/miban/UnifiedAdmin.tsx");
    expect(ui).toContain('order.source === "wangka"');
    expect(ui).toContain("旺咔宠物 ·");
    expect(ui).toContain("打开旺咔管理");
    expect(ui).toContain("order.source !== \"wangka\" && (");
    expect(ui).toContain("!batchMode && order.source !== \"wangka\"");
  });
});
