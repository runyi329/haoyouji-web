import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  formatWangkaOrderDescription,
  normalizeLedgerDate,
  petLedgerCategoryName,
  sharedLedgerCategoryName,
  todayInBeijing,
} from "./wangka-ledger";

const source = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

describe("Wangka pet ledger", () => {
  it("names pet categories from the live pet profile", () => {
    expect(petLedgerCategoryName("团子", "expense")).toBe("团子·支出");
    expect(petLedgerCategoryName("团子", "income")).toBe("团子·收入");
    expect(sharedLedgerCategoryName("expense")).toBe("毛孩子共享·支出");
    expect(sharedLedgerCategoryName("income")).toBe("毛孩子共享·收入");
    const longName = "很".repeat(80);
    expect(petLedgerCategoryName(longName, "expense").length).toBeLessThanOrEqual(48);
  });

  it("keeps automatic order notes short and traceable", () => {
    const description = formatWangkaOrderDescription("WK202612090001", [
      { name: "旺咔全价猫粮 · 鸡肉味", qty: 2 },
      { name: "旺咔冻干 · 三文鱼", qty: 1 },
      { name: "旺咔罐头 · 牛肉", qty: 1 },
      { name: "旺咔零食 · 鸡胸肉", qty: 1 },
    ]);
    expect(description).toContain("WK202612090001");
    expect(description).toContain("×2");
    expect(description).toContain("等4件");
    expect(description.length).toBeLessThanOrEqual(500);
  });

  it("accepts any real date and defaults to today on the client", () => {
    const today = todayInBeijing();
    expect(normalizeLedgerDate(today)).toBe(today);
    expect(() => normalizeLedgerDate("2026/12/09")).toThrow();
    expect(() => normalizeLedgerDate("2026-02-30")).toThrow();
    expect(normalizeLedgerDate("2024-01-15")).toBe("2024-01-15");
    expect(normalizeLedgerDate("2999-01-01")).toBe("2999-01-01");
  });

  it("creates the mapping tables and exposes the ledger router", () => {
    const router = source("./wangka-router.ts");
    expect(router).toContain("ensureWangkaLedgerTables");
    expect(router).toContain("ledger: router({");
    expect(router).toContain("overview: protectedProcedure.query");
    expect(router).toContain("addRecord: protectedProcedure");
    expect(router).toContain("deleteRecord: protectedProcedure");
    expect(router).toContain("assignRecordPet: protectedProcedure");
    expect(router).toContain("syncWangkaLedgerPets(userId)");
    expect(router).toContain("syncWangkaLedgerOrders(userId)");
    expect(router).toContain("syncWangkaLedgerOrders(orderUserId)");
    expect(router).toContain("syncWangkaLedgerOrders(outcome.orderUserId)");
  });

  it("keeps automatic order records idempotent and reversible", () => {
    const service = source("./wangka-ledger.ts");
    expect(service).toContain("wangka_pet_ledger_links");
    expect(service).toContain("wangka_pet_ledger_categories");
    expect(service).toContain("wangka_ledger_order_links");
    expect(service).toContain("uq_wangka_ledger_order (order_id)");
    expect(service).toContain("uq_wangka_ledger_order_record (record_id)");
    expect(service).toContain("SELECT * FROM wangka_ledger_order_links WHERE order_id=? FOR UPDATE");
    expect(service).toContain("status='reversed'");
    expect(service).toContain("deleted_at=NOW(), deleted_by=?");
    expect(service).toContain("商城订单自动记账不能手动删除");
    expect(service).toContain("beforeMaxId");
    expect(service).toContain("记账已提交，但未能确认账目");
    expect(service).toContain("monthExpense");
    expect(service).toContain("SELECT order_id, product_key, image_url FROM wangka_order_items");
    expect(service).toContain("commerce_product_master");
    expect(service).toContain("listImage || snapshotImage");
    expect(service).toContain("orderImageUrl");
    expect(service).toContain("assignWangkaLedgerRecordPet");
    expect(service).toContain("UPDATE ledger_records SET categoryId=?");
    expect(service).toContain("订单已付款，但账目确认失败");
  });

  it("wires the Wangka ledger page and bottom navigation", () => {
    const app = source("../client/src/pages/wangka/WangkaApp.tsx");
    expect(app).toContain("WangkaLedgerPage");
    expect(app).toContain('segments[0] === "ledger"');
    const nav = source("../client/src/pages/wangka/WangkaUi.tsx");
    expect(nav).toContain('key: "ledger"');
    expect(nav).toContain('href: wkPath("/ledger")');
    const page = source("../client/src/pages/wangka/WangkaLedger.tsx");
    expect(page).toContain("记一笔");
    expect(page).not.toContain("TopBar");
    expect(page).toContain('aria-label="记一笔"');
    expect(page).toContain("毛孩子共享");
    expect(page).toContain("orderImageUrl");
    expect(page).toContain("recordPetAvatar");
    expect(page).toContain("rounded-full bg-white object-cover");
    expect(page).not.toContain("rounded-2xl bg-white object-cover");
    expect(page).not.toContain("添加档案");
    expect(page).not.toContain("结余");
    expect(page).toContain('useState<"month" | "all">("all")');
    expect(page).toContain("记录给毛孩子一生的抚养费");
    expect(page).not.toContain("毛孩子的抚养费");
    expect(page).toContain("账目明细");
    expect(page).not.toContain("最近账目");
    expect(page).toContain("mb-1.5 flex items-center gap-1 px-1");
    expect(page).not.toContain("dayRecords.length} 笔");
    expect(page).toContain("moneySuffix");
    expect(page).toContain('record.type === "expense" ? WK.success : WK.danger');
    const recordPage = source("../client/src/pages/wangka/WangkaLedgerRecordPage.tsx");
    expect(recordPage).toContain("petId === 0");
    expect(recordPage).toContain("花给谁");
    expect(recordPage).toContain("账目已更新");
    expect(page).toContain("SharedPetsMark");
    expect(page).toContain("const others = shown.filter");
    expect(page).toContain("const diameter = size * 0.56");
    expect(page).toContain("const diameter = size * 0.52");
    expect(page).not.toContain("Pencil");
    expect(page).not.toContain("小金库");
    expect(page).not.toContain("钱脉");
    expect(page).toContain("WK_BRAND_LOGO");
    expect(page).not.toContain("邀请家人");
    expect(recordPage).toContain("wangka.ledger.deleteRecord");
    const addPage = source("../client/src/pages/wangka/WangkaLedgerAdd.tsx");
    expect(app).toContain("WangkaLedgerAddPage");
    expect(app).toContain('segments[0] === "ledger" && segments[1] === "new"');
    expect(addPage).toContain("wangka.ledger.addRecord");
    expect(addPage).toContain("uploadLedgerImage");
    expect(addPage).toContain('autoCompressImage(file, "receipt")');
    expect(addPage).toContain('type="date"');
    expect(addPage).toContain("w-[150px]");
    expect(addPage).toContain("todayInBeijing");
    expect(addPage).toContain("Array.from(event.target.files)");
    expect(addPage).toContain("商城订单付款后会自动记在");
    expect(addPage).toContain("previewImageUrl");
    const rootApp = source("../client/src/App.tsx");
    expect(rootApp).toContain('path="/p/proj_cg22u3/*"');
    const service = source("./wangka-ledger.ts");
    expect(service).toContain("ledgerSyncCache");
  });

  it("keeps the five-tab bottom navigation on the pet archive home", () => {
    const page = source("../client/src/pages/wangka/WangkaPets.tsx");
    expect(page).toContain("BottomNav");
    expect(page.match(/<BottomNav active="pets" \/>/g)?.length || 0).toBeGreaterThanOrEqual(5);
    expect(page).toContain("pb-[calc(84px+env(safe-area-inset-bottom))]");
    expect(page).toContain('<TopBar title="档案" hideBack />');
  });

  it("shows digital assets on the Wangka wallet card when CNY is zero", () => {
    const page = source("../client/src/pages/wangka/WangkaMe.tsx");
    expect(page).toContain("recharge.getUsdtBalanceSummary");
    expect(page).toContain("recharge.getMultiAssetBalances");
    expect(page).toContain("exchange.getRate");
    expect(page).toContain("总资产估值");
    expect(page).toContain("totalKnown");
    expect(page).toContain("usdtOnly");
    expect(page).toContain("USDT");
    expect(page.indexOf("usdtCnyRateQuery")).toBeLessThan(page.indexOf("if (context.isLoading)"));
  });

  it("offers a manual address correction when Photon street data is wrong", () => {
    const picker = source("../client/src/pages/wangka/WangkaLocationPicker.tsx");
    expect(picker).toContain("photon.komoot.io");
    expect(picker).toContain("地址不准？手动填写");
    expect(picker).toContain("手动填写地址");
    expect(picker).toContain("坤玉府");
  });
});
