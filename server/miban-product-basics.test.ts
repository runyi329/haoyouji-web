import { describe, expect, it } from "vitest";
import { mibanLimitedProducts, type LimitedProduct } from "../shared/miban-limited-products";
import {
  assertMibanProductShipping, formatMibanProductShipping, MIBAN_SHIPPING_COLLECT_NOTICE,
  MIBAN_SHIPPING_PROVINCES, mibanProductPriceToCents, parseMibanAddressProvince,
  productBasicsPatchSchema, productBasicsSaveSchema, productShippingPolicySchema,
  resolveMibanProductBasics, toProductBasicsSku, validateMibanProductBasicsPatch,
} from "../shared/miban-product-basics";

const base = mibanLimitedProducts.find(p => p.key === "herbalife-protein-shake-portable")!;
const resolved = () => resolveMibanProductBasics(base);
const skuList = () => base.skus.map(toProductBasicsSku);
function shipping(mode: "inherit" | "free" | "collect", coverage: "all" | "only" | "exclude", provinces: string[]): LimitedProduct {
  return resolveMibanProductBasics(base, { shipping: { mode, coverage, provinces } }, 1);
}

describe("基础资料纯覆盖", () => {
  it("所有默认商品深拷贝且version0/未知运费不冒充包邮", () => {
    for (const p of mibanLimitedProducts) {
      const r = resolveMibanProductBasics(p);
      expect(r.productBasics).toMatchObject({ version: 0, shipping: { mode: "inherit", coverage: "all", provinces: [] }, addedSkuIds: [] });
      const { productBasics: _meta, ...plain } = r;
      expect(plain).toEqual(p);
      r.card.title = "不污染模板";
      expect(p.card.title).not.toBe("不污染模板");
    }
    expect(formatMibanProductShipping({ mode: "inherit", coverage: "all", provinces: [] })).toContain("不新增包邮承诺");
  });
  it("改名字仅标题，视觉/身份/正文/订单规则不变，信息按固定label适配", () => {
    const p = structuredClone(base);
    p.detail.notices.push({ label: "产地", text: "原产地" }, { label: "储存条件", text: "原储存" });
    p.detail.logistics.push({ title: "发货地", description: "原发货地" });
    const r = resolveMibanProductBasics(p, { name: "新商品名", information: { origin: "新产地", dispatchLocation: "浙江省杭州市", manufacturer: "生产企业" } }, 2);
    expect(r.card.title).toBe("新商品名"); expect(r.detail.title).toBe("新商品名");
    expect(r.brand).toBe(p.brand); expect(r.key).toBe(p.key); expect(r.category).toBe(p.category); expect(r.checkoutGroupKey).toBe(p.checkoutGroupKey);
    expect(r.card.image).toBe(p.card.image); expect(r.card.theme).toEqual(p.card.theme); expect(r.detail.heroImages).toEqual(p.detail.heroImages);
    expect(r.detail.description).toBe(p.detail.description); expect(r.orderPolicy).toEqual(p.orderPolicy);
    expect(r.detail.notices).toContainEqual({ label: "产地", text: "新产地" });
    expect(r.detail.notices).toContainEqual({ label: "储存条件", text: "原储存" });
    expect(r.detail.notices).toContainEqual({ label: "生产商", text: "生产企业" });
    expect(r.detail.logistics.at(-1)).toEqual({ title: "发货地", description: "浙江省杭州市" });
  });
  it("只改shipping或信息不意外统一原有不同card/detail标题", () => {
    const p = mibanLimitedProducts.find(p => p.card.title !== p.detail.title)!;
    const old = resolveMibanProductBasics(p, { shipping: { mode: "collect", coverage: "all", provinces: [] } }, 1);
    const overlay = validateMibanProductBasicsPatch(p, old, { information: { origin: "产地" } });
    const r = resolveMibanProductBasics(p, overlay, 2);
    expect(r.card.title).toBe(p.card.title); expect(r.detail.title).toBe(p.detail.title);
  });
  it.each(["key", "productKey", "brand", "category", "status", "checkoutGroupKey", "card", "detail", "orderPolicy", "image", "theme", "description"])("reject顶层未知/禁止key %s", key => {
    expect(() => productBasicsPatchSchema.parse({ name: "标题", [key]: "篡改" })).toThrow();
  });
  it("reject所有嵌套未知keys与空值，不容许HTML、任意运费或空patch", () => {
    for (const information of [{ origin: "" }, { origin: " " }, { origin: null }, { unknown: "x" }, { origin: "<b>浙江</b>" }]) expect(() => productBasicsPatchSchema.parse({ information })).toThrow();
    for (const shipping of [{ mode: "free", coverage: "all", provinces: [], price: 5 }, { mode: "custom", coverage: "all", provinces: [] }]) expect(() => productBasicsPatchSchema.parse({ shipping })).toThrow();
    expect(() => resolveMibanProductBasics(base, { name: "恶意", card: { image: "https://bad" } } as any, 1)).toThrow();
    expect(() => resolveMibanProductBasics(base, { skus: [{ ...skuList()[0], image: "https://bad" }] } as any, 1)).toThrow();
    for (const key of ["image", "heroImages", "detailImage", "detailImages", "featured", "productBasics"]) expect(() => productBasicsPatchSchema.parse({ skus: [{ ...skuList()[0], [key]: "bad" }] })).toThrow();
    expect(() => productBasicsPatchSchema.parse({})).toThrow(); expect(() => productBasicsPatchSchema.parse({ information: {} })).toThrow();
    expect(() => productBasicsSaveSchema.parse({ storefront: "miban-limited", productKey: base.key, version: 0, requestId: "00000000-0000-4000-8000-000000000001", patch: { name: "标题" }, operatorId: 1 })).toThrow();
  });
  it.each([0, -1, NaN, Infinity, 1.001, 1.000000001, 0.1 + 0.2, 10_000_000.01])("价格不round无效值 %s", value => expect(() => mibanProductPriceToCents(value)).toThrow());
  it("价格准确整数分，不reject二进制表示的合法两位数字", () => {
    expect(mibanProductPriceToCents(19.9)).toBe(1990); expect(mibanProductPriceToCents(0.29)).toBe(29);
    expect(mibanProductPriceToCents(1.01)).toBe(101); expect(mibanProductPriceToCents(0.01)).toBe(1);
  });
  it("已有SKU不得删除、ID稳定、停用保留图", () => {
    expect(() => validateMibanProductBasicsPatch(base, resolved(), { skus: skuList().slice(1) })).toThrow("不可删除");
    const list = skuList(); list[0].active = false; list[0].priceCny = 100.01;
    const r = resolveMibanProductBasics(base, validateMibanProductBasicsPatch(base, resolved(), { skus: list }), 1);
    expect(r.skus[0]).toMatchObject({ id: base.skus[0].id, active: false, priceCny: 100.01 });
    expect(r.skus[0].detailImages).toEqual(base.skus[0].detailImages);
  });
  it("新增默认inactive，source只继承图片，不复制featured/价格/数量", () => {
    const added: any = { ...skuList()[0], id: "new-package", sourceSkuId: base.skus[0].id, priceCny: 11.11, quantityPerOrder: 3 };
    delete added.active;
    const r = resolveMibanProductBasics(base, validateMibanProductBasicsPatch(base, resolved(), { skus: [...skuList(), added] }), 1);
    const s = r.skus.at(-1)!;
    expect(s).toMatchObject({ id: "new-package", active: false, priceCny: 11.11, quantityPerOrder: 3, productBasics: { isNew: true, sourceSkuId: base.skus[0].id } });
    expect(s.featured).toBeUndefined(); expect(s.detailImages).toEqual(base.skus[0].detailImages); expect(r.productBasics!.addedSkuIds).toEqual(["new-package"]);
    // Explicit basic eligibility is allowed; only an independently enabled 0/0 stock state can sell.
    const list = r.skus.map(toProductBasicsSku); list.at(-1)!.active = true;
    const updated = resolveMibanProductBasics(base, validateMibanProductBasicsPatch(base, r, { skus: list }), 2);
    expect(updated.skus.at(-1)!.active).toBe(true);
  });
  it("新SKU不可跨产品继承/挪用，source一经保存不可变，重复ID拒绝", () => {
    const newSku = { ...skuList()[0], id: "new-package", sourceSkuId: base.skus[0].id };
    const other = mibanLimitedProducts.find(p => p.key !== base.key)!;
    expect(() => validateMibanProductBasicsPatch(base, resolved(), { skus: [...skuList(), { ...newSku, id: other.skus[0].id }] }, mibanLimitedProducts)).toThrow("其他商品");
    expect(() => validateMibanProductBasicsPatch(base, resolved(), { skus: [...skuList(), { ...newSku, sourceSkuId: other.skus[0].id }] })).toThrow("本商品");
    expect(() => validateMibanProductBasicsPatch(base, resolved(), { skus: [...skuList(), skuList()[0]] })).toThrow("不可重复");
    const r = resolveMibanProductBasics(base, validateMibanProductBasicsPatch(base, resolved(), { skus: [...skuList(), newSku] }), 1);
    const list = r.skus.map(toProductBasicsSku); list.at(-1)!.sourceSkuId = base.skus[1].id;
    expect(() => validateMibanProductBasicsPatch(base, r, { skus: list })).toThrow("不可变");
    list[0].sourceSkuId = base.skus[1].id;
    expect(() => validateMibanProductBasicsPatch(base, resolved(), { skus: list })).toThrow("身份");
  });
  it.each([{ quantityPerOrder: 0 }, { quantityPerOrder: 1.1 }, { maxPurchaseQty: 21 }, { maxPurchaseQty: 0 }, { fruitCountPerUnit: 0 }, { unitLabel: "无限" }])("拒绝不合法数量单位 %j", patch => {
    expect(() => productBasicsPatchSchema.parse({ skus: [{ ...skuList()[0], ...patch }] })).toThrow();
  });
});

describe("固定配送模板及严格省级校验", () => {
  it("包邮/到付文案固定，inherit保留原说明，全部省份可解析", () => {
    expect(formatMibanProductShipping({ mode: "free", coverage: "all", provinces: [] })).toBe("包邮");
    expect(formatMibanProductShipping({ mode: "collect", coverage: "only", provinces: ["浙江省"] })).toBe(`不包邮／运费到付：${MIBAN_SHIPPING_COLLECT_NOTICE}；仅配送地区：浙江省`);
    const p = structuredClone(base); p.detail.logistics.push({ title: "运费", description: "原运费待核实" });
    expect(formatMibanProductShipping({ mode: "inherit", coverage: "all", provinces: [] }, p)).toBe("原运费待核实");
    for (const province of MIBAN_SHIPPING_PROVINCES) expect(parseMibanAddressProvince(` ${province}某市某路1号 `)).toBe(province);
  });
  it.each(["杭州市浙江省路1号", "浙江杭州", "上海浦东", "中国浙江省杭州市", "张三 浙江省杭州市", "新疆乌鲁木齐", "", "不详"])("不模糊包含/猜省级：%s", address => expect(parseMibanAddressProvince(address)).toBeNull());
  it("省级白名单与coverage组合严格且canonical排序", () => {
    for (const policy of [
      { mode: "free", coverage: "only", provinces: [] }, { mode: "free", coverage: "exclude", provinces: [] },
      { mode: "free", coverage: "all", provinces: ["浙江省"] }, { mode: "free", coverage: "only", provinces: ["浙江"] },
      { mode: "free", coverage: "only", provinces: ["浙江省", "浙江省"] },
    ]) expect(() => productShippingPolicySchema.parse(policy)).toThrow();
    expect(productShippingPolicySchema.parse({ mode: "free", coverage: "only", provinces: ["浙江省", "北京市"] }).provinces).toEqual(["北京市", "浙江省"]);
  });
  it("到付必须boolean true，不从钱包扣未知运费；无地区限制旧地址可下单", () => {
    const p = shipping("collect", "all", []);
    expect(() => assertMibanProductShipping(p, "旧地址", false)).toThrow("已知晓运费到付");
    expect(() => assertMibanProductShipping(p, "旧地址", "true" as any)).toThrow();
    expect(() => assertMibanProductShipping(p, "旧地址", true)).not.toThrow();
    expect(() => assertMibanProductShipping(resolved(), "旧地址")).not.toThrow();
  });
  it("only/exclude严格拒绝超范围/无法识别，province优先于整串且不接受错误省名回退", () => {
    const p = shipping("free", "only", ["浙江省"]);
    expect(() => assertMibanProductShipping(p, "浙江省杭州市某路")).not.toThrow();
    expect(() => assertMibanProductShipping(p, "北京市朝阳区")).toThrow("不配送");
    expect(() => assertMibanProductShipping(p, "杭州市浙江省路")).toThrow("无法识别");
    expect(() => assertMibanProductShipping(p, { province: "浙江省", receiverAddress: "北京市某路" })).not.toThrow();
    expect(() => assertMibanProductShipping(p, { province: "浙江", receiverAddress: "浙江省杭州市" })).toThrow("无法识别");
    expect(() => assertMibanProductShipping(shipping("inherit", "exclude", ["浙江省"]), "浙江省杭州市")).toThrow("不配送");
  });
});
