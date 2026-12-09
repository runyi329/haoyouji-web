import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { detectWaybillCourier, normalizeWaybill } from "../client/src/components/waybill/waybill-courier";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("旺咔快递单扫码识别", () => {
  it("归一化扫码结果中的空格与大小写", () => {
    expect(normalizeWaybill(" sf 1234 5678 9012 ")).toBe("SF123456789012");
    expect(normalizeWaybill("ZTO-780123456789")).toBe("ZTO-780123456789");
  });

  it("识别带明确前缀的快递公司", () => {
    expect(detectWaybillCourier("SF123456789012")?.name).toBe("顺丰速运");
    expect(detectWaybillCourier("JDVA12345678901")?.name).toBe("京东物流");
    expect(detectWaybillCourier("JT123456789012")?.name).toBe("极兔速递");
    expect(detectWaybillCourier("YT123456789012")?.name).toBe("圆通速递");
    expect(detectWaybillCourier("ZTO123456789012")?.name).toBe("中通快递");
    expect(detectWaybillCourier("STO123456789012")?.name).toBe("申通快递");
    expect(detectWaybillCourier("YD123456789012")?.name).toBe("韵达快递");
    expect(detectWaybillCourier("DP123456789012")?.name).toBe("德邦快递");
    expect(detectWaybillCourier("DBL123456789012")?.name).toBe("德邦快递");
    expect(detectWaybillCourier("EMS123456789")?.name).toBe("中国邮政EMS");
    expect(detectWaybillCourier("EA123456789CN")?.name).toBe("中国邮政EMS");
  });

  it("纯数字单号不猜测快递公司", () => {
    expect(detectWaybillCourier("780123456789")).toBeNull();
    expect(detectWaybillCourier("123456789012")).toBeNull();
  });

  it("从查询链接中提取单号", () => {
    expect(normalizeWaybill("https://m.kuaidi100.com/result.jsp?nu=SF123456789012")).toBe("SF123456789012");
    expect(detectWaybillCourier("https://m.kuaidi100.com/result.jsp?nu=SF123456789012")?.name).toBe("顺丰速运");
    expect(normalizeWaybill("https://example.com/not-a-waybill")).toBe("");
  });

  it("后台发货区接入共享扫码组件、快递公司字段与手动纠正", () => {
    const admin = read("client/src/pages/wangka/WangkaAdmin.tsx");
    expect(admin).toContain("WaybillScanField");
    expect(admin).toContain("trackingCompany");
    expect(admin).toContain("快递公司（可选）");
    const field = read("client/src/components/waybill/WaybillScanField.tsx");
    expect(field).toContain("扫描快递单");
    expect(field).toContain("handleDetected");
    expect(field).toContain("未识别快递公司");
    expect(field).toContain("CameraScanner");
    expect(read("client/src/components/scanner/CameraScanner.tsx")).toContain("BarcodeDetector");
  });

  it("服务端保存并返回快递公司", () => {
    const router = read("server/wangka-router.ts");
    expect(router).toContain("tracking_company VARCHAR(40)");
    expect(router).toContain('ensureOrderColumn("tracking_company"');
    expect(router).toContain("trackingCompany: row.tracking_company");
    expect(router).toContain("trackingCompany: z.string()");
    expect(router).toContain("tracking_company=?");
  });

  it("买家订单页展示快递公司", () => {
    expect(read("client/src/pages/wangka/WangkaOrders.tsx")).toContain("trackingCompany");
  });

  it("米伴与紫鼎发货共用同一扫码识别组件", () => {
    const miban = read("client/src/pages/miban/FulfillmentPanel.tsx");
    expect(miban).toContain("WaybillScanField");
    expect(miban).toContain("companyMode=\"text\"");
    expect(miban).toContain("米伴发货扫描");
    const ziding = read("client/src/pages/ziding/ZidingApp.tsx");
    expect(ziding).toContain("WaybillScanField");
    expect(ziding).toContain("紫鼎发货扫描");
  });

  it("牙办商城与积分兑换商城也共用同一扫码发货组件", () => {
    const yaban = read("client/src/pages/yaban/YabanShopAdminOrders.tsx");
    expect(yaban).toContain("WaybillScanField");
    expect(yaban).toContain("companyMode=\"text\"");
    expect(yaban).toContain("牙办发货扫描");
    expect(yaban).not.toContain('placeholder="物流单号"\n');
    expect(read("server/yaban-shop-router.ts")).toContain("order_status IN ('paid', 'confirmed')");
    const redeem = read("client/src/pages/admin/AdminRedeemOrders.tsx");
    expect(redeem).toContain("WaybillScanField");
    expect(redeem).toContain("积分商城发货扫描");
    expect(redeem).toContain("请填写快递单号");
  });
});
